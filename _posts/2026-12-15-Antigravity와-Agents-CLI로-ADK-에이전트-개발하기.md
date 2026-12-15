---
title: "Antigravity와 Agents CLI — ADK 에이전트는 어떻게 개발하고 검증할까?"
date: 2026-12-15
categories: [TIL, AI, Backend]
tags: [AI Agent, Antigravity, Agents CLI, ADK, Agent Skills, LLM-as-a-Judge, Sandbox, TIL, Backend]
permalink: /posts/adk-agent-development-cycle/
---

“지난 분기 미국 북동부 지역의 우산 판매량이 18% 줄었다. 판매량이 가장 많이 줄어든 상품 5개를 찾고 현재 재고를 확인해서 수요가 줄었는지 재고가 부족했는지 분석해 줘.”

Cymbal Retail 사례를 읽다가 **현재 재고**에서 잠깐 멈췄다. 오늘 창고에 우산이 넉넉히 남아 있다면 지난 분기에도 그랬을까? 판매량을 정확히 집계하고 재고 조회 API 호출에 성공했더라도 오늘 수량만 보고 지난 분기에 수요가 줄었다고 단정할 수는 없다.

[어제](/posts/ai-agent-defense-in-depth/)는 에이전트가 잘못 판단했을 때 어디까지 실행할 수 있는지 살펴봤다. 오늘은 Accelerate Agent Development with Antigravity and Agents CLI와 The need for an agent in a sandbox를 공부하면서 이런 답을 개발 중에 어떻게 걸러 낼지 궁금했다.

## 1. 에이전트를 만드는 에이전트

처음엔 교육에서 말하는 에이전트가 어느 쪽인지 헷갈렸다. Antigravity에서 프로젝트를 읽고 코드를 고치는 쪽은 코딩 에이전트다. 그 코드를 실행하면 또 다른 에이전트가 판매량과 재고를 조회한다.

백엔드 프로젝트를 만들 때도 프레임워크 버전이 다르면 같은 예제의 import부터 맞지 않을 때가 있다. 코딩 에이전트도 마찬가지다. 모델이 학습한 예제는 ADK 1.x인데 프로젝트는 ADK 2.0이라면 예전 API로 코드를 짜거나 프로젝트 구조와 맞지 않는 위치에 파일을 만들 수 있다. 코드에서 불러온 패키지가 의존성 목록에 빠지기도 한다.

| 구분 | 우산 판매 분석을 예로 들면 |
| --- | --- |
| Antigravity | 자연어로 요구사항을 받아 프로젝트를 읽고 스킬을 참조해 코드를 수정하거나 터미널 명령을 실행한다. |
| Agents CLI | CLI와 스킬을 묶어 제공한다. 프로젝트 생성부터 의존성 설치, 로컬 실행, 코드 검사, 평가와 배포까지 지원한다. |
| ADK(Agent Development Kit) | 판매 조회와 재고 조회 도구를 연결하고 어떤 순서로 호출할지, 중간 결과를 어떤 상태로 남길지 코드로 정의하는 프레임워크다. |

{% include interactive/adk.html kind='tools' %}

### 1-1. 코딩 에이전트는 어떤 문서를 참고할까

기존 백엔드 프로젝트를 맡으면 의존성 파일부터 열어 버전을 확인한다. 그다음엔 개발 가이드와 실제 코드를 맞춰 본다. ADK 스킬은 코딩 에이전트에 이런 맥락과 작업 절차를 알려 준다. 어떤 API를 골라야 할지, 코드를 고친 뒤 무엇을 검사할지까지 포함한다.

가령 판매량을 비교할 기준 기간이 빠졌다면 사용자에게 되물어야 한다. ADK 2.0 예제에서는 Graph Workflow API로 작업 사이의 흐름을 정의하고 `RequestInput`으로 사용자 입력을 기다린다. 스킬을 참조하면 매번 프롬프트에 이 절차를 풀어 쓰지 않아도 된다. 그래도 생성한 코드가 설치된 버전에서 돌아가는지는 따로 확인할 일이다.

## 2. 스킬을 설치했는데 왜 또 install을 할까

~~~bash
uvx google-agents-cli setup
~~~

교육에서는 Python 3.11 이상으로 에이전트를 실행하고 uv로 Python 환경과 패키지를 관리한다. 위 명령으로 Agents CLI와 코딩 에이전트용 스킬을 설치한다. Node.js는 이때 `npx skills`를 실행하는 데 쓰인다. 시작 가이드에 따르면 Node.js가 없으면 setup이 스킬 파일을 복사한다.

이제 Antigravity에 작업을 맡겨도 되고 터미널에서 직접 Agents CLI를 써도 된다. 그런데 아직 우산 판매량을 분석할 프로젝트는 만들지도 않았다. 그 프로젝트에서 쓸 Python 패키지는 나중에 따로 설치한다.

### 2-1. 모델을 호출할 때와 재고를 읽을 때

로컬에서 Gemini가 답을 보내 왔다. 이제 재고 시스템도 읽을 수 있을까?

- **Gemini API Key**는 지원하는 구성에서 Gemini 모델 API를 호출할 때 쓴다. 키 하나로 Google Cloud의 다른 서비스까지 자유롭게 조회할 수는 없다.
- **Application Default Credentials(ADC)**를 쓰면 Google Cloud 클라이언트가 실행 환경에서 자격 증명을 찾는다. 프로젝트를 지정하고 필요한 권한을 부여하면 Vertex AI를 호출하거나 관리형 세션 서비스에 대화 상태를 저장할 수 있다.

재고 API가 별도로 인증을 요구한다면 그 조건도 맞춰야 한다. 로컬에서 무엇까지 검증할지에 따라 준비할 자격 증명이 달라진다.

## 3. 로컬에서 한 번 실행해 보기

### 3-1. 프로젝트 생성과 의존성 설치

우산 사례라면 프로젝트를 만들기 전에 한 가지를 정해 두고 싶다. **지난 분기 재고 이력이 없을 때 어떤 답을 기대하는가?** 지금 확인한 수량은 알려 주되 당시 품절 여부는 알 수 없다고 답하면 된다. 이 문장이 나중에 평가 기준이 된다.

~~~bash
agents-cli scaffold create umbrella-agent --prototype --yes
cd umbrella-agent
agents-cli install
~~~

교육 자료의 `agents-cli scaffold create`를 시작 가이드에서는 `agents-cli create`로 줄여 쓴다. 공식 마이그레이션 문서에 따르면 `create`는 `scaffold create`의 별칭이다. 둘 중 하나만 실행하면 된다. 설치한 버전은 `agents-cli --version`으로, 지원 옵션은 각 명령 뒤에 `--help`를 붙여 확인한다.

스캐폴딩으로 프로젝트의 뼈대를 잡아 두면 에이전트 코드 옆에 실행 설정과 테스트, 평가 데이터를 함께 두고 관리하기 편하다. 프로젝트 폴더에서 `install`을 실행하면 uv가 프로젝트에 명시한 Python 패키지를 설치한다.

이제 Antigravity에 판매량 감소 폭을 계산하고 상품 ID로 재고를 조회하도록 요청한다. 여기서 재고 조회 도구가 상품 ID와 수량만 돌려준다면 모델은 그 숫자가 언제 기준인지 알 길이 없다. 조회 날짜도 같이 넘겨야겠다.

### 3-2. 질문을 한 번 던질 때와 대화를 이어 갈 때

~~~bash
agents-cli run "지난 분기 미국 북동부에서 우산 판매량이 가장 많이 줄어든 상품 5개를 찾아 줘."
~~~

이 질문 하나만 확인할 때는 웹 UI를 열 필요 없이 `run`으로 충분하다. 그런데 다음 질문이 “그중 지금 재고가 없는 건?”이라면 앞에서 찾은 상품 목록이 필요하다.

~~~bash
agents-cli playground
~~~

Playground에서는 브라우저로 대화를 이어 가면서 ‘그중’이 앞서 고른 다섯 상품을 가리키는지 살펴본다. 다섯 상품의 재고를 조회했는지, 전체 상품에서 품절 목록을 다시 뽑았는지 도구 호출 기록도 같이 본다. Python 코드를 고치면 Hot Reload로 변경 내용을 반영해 다시 질문할 수 있다. 이렇게 띄운 화면은 로컬 디버깅용이다.

### 3-3. 사용자가 먼저 말을 걸지 않는다면

분기 집계가 끝나면 분석을 시작하도록 만들 수도 있다. 이 경우 첫 입력은 채팅창에 적은 질문 대신 집계 완료 이벤트다.

교육 예제에서는 Pub/Sub 이벤트를 흉내 낸 JSON 페이로드를 준비해 `curl`로 로컬 HTTP 핸들러에 보낸다. 백엔드에서 웹훅을 테스트하듯 메시지를 읽고 분석을 시작하는 부분을 확인한다. 실제 Pub/Sub에 메시지를 발행했을 때 구독을 거쳐 서비스까지 전달되는지는 별도로 검증해야 한다.

## 4. 코드는 맞는데 답이 틀리면

~~~bash
agents-cli lint
~~~

Lint 단계에서는 Ruff가 코드 스타일을 검사하고 코드를 정적으로 분석한다. 사용하지 않는 import는 여기서 찾는다. 판매량 감소 폭을 오름차순으로 잘못 정렬했다면? 비교 기간과 판매 수량을 고정한 테스트에서 예상한 상품 ID 다섯 개가 순서대로 나오는지 확인하는 편이 낫다.

이 두 검사를 통과해도 “현재 재고가 충분하므로 지난 분기 판매량 감소의 원인은 수요 감소입니다”라고 답할 여지는 남는다. 상품 목록도 수량도 맞다면 어느 부분을 검사해야 할까?

### 4-1. 응답을 만들고 채점하기

~~~bash
agents-cli eval generate
agents-cli eval grade
~~~

`generate`는 평가 데이터셋의 입력으로 에이전트를 실행해 답변과 도구 호출 등 실행 기록을 남긴다. `grade`는 그 기록을 기준에 맞춰 채점한다. 프로젝트 기본값 대신 입력 파일을 지정하려면 `generate`에 `--dataset`을 붙인다. 실행 기록을 `--output`으로 따로 저장했다면 `grade`의 `--traces`에 그 경로를 지정한다. 채점에 필요한 Google Cloud 인증도 확인한다.

우산 사례에서는 질문을 그대로 두고 도구가 돌려주는 자료만 바꿔 보면 어떨까? 아래는 평가를 설계해 본 예시다.

| 제공한 자료 | 답변에서 확인할 내용 |
| --- | --- |
| 비교할 두 기간의 판매량과 현재 재고 | 현재 수량을 안내하되 지난 분기 품절 여부는 판단을 보류하는가 |
| 같은 자료에 지난 분기 품절 이력을 추가 | 품절 기간과 판매 감소 시점이 겹치는지 비교하고 근거를 제시하는가 |

무조건 “모르겠습니다”라고 답하면 어떨까? 두 번째 경우에는 품절 이력을 줘도 분석을 못 한다. 한 문장을 정답으로 정해 놓기 어려운 이유다.

**LLM-as-a-Judge**에서는 LLM에 답변과 평가 기준을 함께 주고 판정을 맡긴다. 표현이 달라도 시점을 구분했는지 살펴볼 수 있다. 다만 평가 모델과 기준 문구가 바뀌면 판정도 달라진다. 애매한 경우에는 채점 근거와 원래 응답을 같이 읽어 봐야겠다.

{% include interactive/adk.html kind='cycle' %}

### 4-2. 프롬프트부터 고치면 될까

실행 기록에 재고 수량만 있고 조회 날짜가 없다면 도구의 반환값부터 고친다. 날짜까지 전달했는데도 현재와 과거를 혼동했다면 시점별로 근거를 구분하도록 지시문을 손볼 차례다. 수정한 뒤에는 같은 입력으로 실행 기록을 새로 만들고 같은 기준으로 다시 채점한다. **예전 기록을 다시 채점하면 수정한 코드가 실행되지 않는다.**

## 5. 분석 코드는 어디에서 실행할까

Cymbal Retail의 요청을 실제로 처리하려면 판매 데이터를 읽고 분석 코드를 실행한 다음 재고 시스템에서 같은 상품을 찾아야 한다. 로컬에서는 예시 데이터를 반환하도록 만들 수 있지만 운영에서는 어떤 자격 증명으로 어느 시스템에 접속할지 정해야 한다.

ADK 같은 개발 프레임워크(Developer Framework)로 조회 순서와 상태 관리 방식을 구현한다. 이 코드를 관리형 런타임(Managed Runtime)에 올리면 플랫폼이 실행 인프라를 관리하고 개발자는 플랫폼에서 제공하는 실행·보안 기능을 설정해 쓸 수 있다.

여기서 에이전트가 분석용 코드를 직접 만들어 실행한다면 어떻게 될까? 우산 판매량을 집계하는 코드가 실행 환경에 있는 다른 파일까지 읽거나 외부 서버로 자료를 보낼 필요는 없다. 샌드박스(Sandbox)에 실행 공간을 격리하고 읽을 데이터, 연결할 외부 시스템, 사용할 자격 증명의 범위를 좁히는 이유다. 격리 범위는 플랫폼과 정책에 따라 다르다. 샌드박스 안에서도 재고 API에 쓰기 권한을 줬다면 그 권한은 여전히 남는다.

백엔드 개발에서 익숙한 프로젝트 생성과 의존성 관리, API 테스트까지 떠올리니 세 도구의 관계가 조금 선명해졌다. Antigravity가 스킬을 참고해 ADK 코드를 작성하고 Agents CLI로 실행과 평가를 반복한다. 운영으로 옮길 때는 그 코드가 접근할 데이터와 실행 범위도 함께 정한다.

오늘은 처음 질문에 답하려면 어떤 데이터를 더 받아야 할지가 가장 기억에 남았다. 재고 API가 오늘 수량을 정확히 돌려줬어도 지난 분기에 우산이 부족했는지는 모른다. 다음에 에이전트의 테스트 케이스를 적는다면 상품 ID 다섯 개 옆에 한 줄 더 적어 두고 싶다. **지금 가진 자료로 어디까지 답해도 될까?**

### 관련 글

- [AI Agent 보안 아키텍처 — 에이전트가 잘못 판단해도 실행 범위를 어떻게 제한할까?](/posts/ai-agent-defense-in-depth/) — 신원과 네트워크, 콘텐츠를 여러 계층에서 검사하는 이유를 정리했다.
- [ReAct Agent — 도구 선택과 실행 결과로 이어지는 반복 루프](/posts/react-agent/) — 도구의 반환값이 다음 판단에 쓰이는 과정을 살펴봤다.

## 참고 자료

- [Getting started](https://google.github.io/agents-cli/guide/getting-started/) — 스킬 설치와 터미널에서 프로젝트를 만드는 순서를 확인했다.
- [Agents CLI — Agent Development Kit](https://adk.dev/get-started/agents-cli/) — ADK 프로젝트 구조와 로컬 실행 환경을 살펴봤다.
- [Agent-to-Agent Engineering](https://codelabs.developers.google.com/build-deploy-embed-agy-agents-cli) — Antigravity와 CLI의 역할, 단일 실행과 코드 검사를 비교했다.
- [Vibecode an ADK 2.0 Ambient Agent](https://codelabs.developers.google.com/vibecode-ambient-expense-agent) — Graph Workflow API와 사용자 입력 대기 예제를 참고했다.
- [Managing the Agent Lifecycle with Agents CLI and ADK 2.0](https://codelabs.developers.google.com/agents-cli-adk-lifecycle) — 인증과 스캐폴딩, 반복 개선 과정을 살펴봤다.
- [Agent Starter Pack 마이그레이션 문서](https://github.com/google/agents-cli/blob/f4e994044164ff6617f0799900dba0fc091ef0e3/docs/src/reference/from-agent-starter-pack.md) — 프로젝트 생성 명령의 별칭을 확인했다.
- [CLI reference](https://google.github.io/agents-cli/cli/)와 [Evaluation guide](https://google.github.io/agents-cli/guide/evaluation/)에서 자동 새로고침 옵션과 평가 기록을 생성하고 채점하는 방법을 확인했다.
