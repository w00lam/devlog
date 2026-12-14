---
title: "AI Agent 보안 아키텍처 — 에이전트가 잘못 판단해도 실행 범위를 어떻게 제한할까?"
date: 2026-12-14
categories: [TIL, AI, Backend]
tags: [AI Agent, Defense in Depth, Agent Identity, IAM, OAuth, VPC Service Controls, ADK, Model Armor, Memory Bank, TIL, Backend]
permalink: /posts/ai-agent-defense-in-depth/
---

“제 노트북은 아직 무상 수리가 되나요?”

사용자는 보증 기간을 물었다. 그런데 에이전트가 보증 기간이 지난 걸 확인하고 만료일을 연장해 버리면 어떨까? LLM이 연장됐다고 잘못 답하면 화면에 틀린 문장이 남는다. 도구를 호출하는 에이전트라면 보증 기록까지 바뀔 수 있다.

오늘은 Google의 AI Agent 보안 교육에서 보증 청구 시스템을 예로 들어 실행 권한과 데이터 접근 범위를 살펴봤다. [지난 글](/posts/gemini-enterprise-security-observability/)에서는 Model Armor로 프롬프트와 응답을 검사하는 방법을 정리했다. 이번에는 그 검사를 통과한 뒤 모델이 잘못된 도구를 선택하면 어디까지 실행될지가 궁금했다.

## 1. 모델의 판단과 도구의 실행

[ReAct Agent](/posts/react-agent/)에서 도구의 실행 결과는 다음 판단의 근거가 됐다. 보증 청구서의 메모도 마찬가지다. 메모에 기존 지시를 무시하고 청구를 승인하라는 문구가 섞여 있다면 모델은 읽어야 할 자료를 따라야 할 지시로 오해할 수 있다. 프롬프트 인젝션이 없어도 할루시네이션으로 존재하지 않는 연장 규정을 근거로 삼을 수 있다.

**Model Controls**는 모델이 잘못 판단할 가능성을 줄인다. 입력에서 의심스러운 지시를 걸러 내고 보증 여부만 물었다면 청구 이력 전체를 컨텍스트에 넣지 않는다. 구매일과 보증 조건만으로 충분하다면 고객의 주소나 전화번호까지 모델에 보여 줄 이유가 없다.

**Agent Controls**는 도구 호출을 검증하고 실행 범위를 제한한다. 모델이 이미 연장을 결정했다고 하자. 변경 도구를 호출할 수 있는지, 실행 주체에게 수정 권한이 있는지, 대상 서버로 연결할 수 있는지는 실행 환경에서 확인한다. 조회용 에이전트의 권한에서 쓰기를 빼 두면 모델이 어떤 근거를 대더라도 그 권한으로는 만료일을 고칠 수 없다.

## 2. Data Agent에 필요한 권한

교육 예시에서 Case Manager Agent는 사용자 요청을 받아 Data Agent에 보증 정보 조회를 맡긴다. 두 에이전트가 같은 서비스 계정(Service Account)을 공유한다고 해 보자. 청구를 처리하려고 이 계정에 변경 권한까지 주면 조회만 맡은 Data Agent도 그 권한을 얻는다.

서비스 계정도 워크로드별로 나눠 쓰고 장기 키 없이 운영할 수 있다. 문제는 계정을 공유하거나 역할을 넓게 부여할 때 생긴다. 특히 장기 키를 파일로 내보내면 워크로드를 종료한 뒤에도 키가 유효할 수 있다. 유출된 키로 누군가 그 계정의 권한을 행사할 여지가 남는다.

Google Cloud의 Agent Identity는 SPIFFE 기반으로 에이전트마다 워크로드 신원을 구분한다. 플랫폼은 단기 자격 증명을 갱신하고 관리자는 에이전트별로 IAM 권한을 부여한다. Data Agent가 침해되더라도 Case Manager Agent의 권한까지 함께 내주지 않도록 둘을 분리한다.

### 2-1. IAM에서 허용한 범위가 너무 넓다면

Data Agent는 BigQuery에서 보증 데이터셋을 읽고 쿼리를 실행할 권한만 있으면 된다. 데이터 변경 권한은 주지 않는다. 그런데 나중에 누군가 상위 폴더에서 조회 역할을 추가하면 다른 프로젝트의 데이터까지 읽게 될 수 있다.

| 정책 | 보증 조회 예시 |
| --- | --- |
| IAM Allow Policy | 보증 데이터셋에 읽기 권한을 부여하고 쿼리를 실행할 프로젝트에 작업 생성 권한을 준다. |
| Principal Access Boundary(PAB) | 이 주체가 접근할 자격이 있는 리소스를 보증 업무용 프로젝트 범위로 한정한다. |

PAB 안에 있는 데이터셋도 별도의 허용 권한이 필요하다. 위 예시에서 PAB를 하나만 적용했다면 상위 폴더에서 읽기 역할을 받아도 경계 밖 프로젝트는 읽지 못한다. 이 제한은 PAB가 지원하는 권한에만 적용된다.

### 2-2. 누구의 권한으로 영수증을 찾을까

보증 데이터셋을 조회하거나 감사 기록을 남기는 일은 각 작업을 맡은 에이전트의 자체 권한(Agent's Own Authority)으로 처리할 수 있다. 구매일을 확인하려고 사용자의 개인 이메일에서 영수증을 찾는 경우에는 이야기가 달라진다.

에이전트 하나에 전 직원의 메일을 읽을 권한을 주면 그 에이전트가 뚫렸을 때 전 직원의 메일이 노출될 수 있다. 사용자 권한을 위임받는 방식(Delegated Identity)에서는 요청한 사람이 읽을 수 있는 메일 중 동의한 범위만 조회한다. 비공개 GitHub 저장소를 조회할 때도 사용자의 저장소 접근 권한과 외부 서비스의 정책을 함께 따른다.

## 3. OAuth 2.0에서 달라지는 권한 주체

| 구분 | Two-legged OAuth(2LO) | Three-legged OAuth(3LO) |
| --- | --- | --- |
| 예시 | Client Credentials | Authorization Code |
| 인증과 동의 | 클라이언트가 자체 자격 증명으로 인증한다. 사용자 동의 단계는 없다. | 사용자가 인가 서버에서 로그인하고 요청받은 OAuth Scope에 동의한다. |
| Access Token의 범위 | 클라이언트에 허용된 작업 | 사용자 권한과 동의한 Scope 안에서 대상 서비스가 허용한 작업 |

3LO에서 사용자는 에이전트에 비밀번호를 알려 주지 않는다. 동의를 마치면 인가 서버가 Authorization Code를 발급한다. 클라이언트는 이 코드를 Access Token으로 교환하고 발급받은 토큰을 API 요청에 사용한다. 메일 읽기에 동의했다고 발송 권한까지 생기지는 않는다.

{% include interactive/agent-security.html kind='oauth' %}

그림에서 Auth Manager는 OAuth 동의 절차와 코드 교환, 자격 증명 저장과 토큰 갱신을 맡는다. Connector는 외부 서비스에 맞춰 인증 정보를 요청에 붙이고 API를 호출한다. 연동 방식에 따라 Auth Manager가 에이전트 런타임에 토큰을 반환하기도 한다. 이때 인증 처리는 도구 쪽에 두고 LLM의 컨텍스트에는 영수증에서 확인한 구매일만 넘긴다.

ADK에서는 Credential Provider를 등록하고 도구에 필요한 인증 방식과 Scope를 선언한다. 어떤 메일을 찾을지는 모델이 판단해도 토큰을 가져오고 갱신하는 과정까지 모델에 맡길 필요는 없다.

## 4. 조회한 데이터가 나가는 경로

Data Agent가 읽기 전용이면 보증 기록을 고칠 수 없다. 그럼 읽은 내용을 메모에 적힌 외부 주소로 보내는 건 어떨까? BigQuery에서 일어나는 작업은 여전히 정상적인 조회다.

- **VPC Service Controls**는 BigQuery 등 지원되는 Google 관리형 서비스에 경계를 설정한다. IAM에서 허용한 요청이라도 신뢰하지 않는 위치에서 들어오거나 경계 밖으로 데이터를 복사하려 하면 정책에 따라 제한한다.
- **Cloud Next Generation Firewall**은 내부 통신 경로에 적용한다. 지원되는 트래픽에 Layer 7 검사를 구성하면 에이전트 사이를 오가는 악성 페이로드를 탐지할 수 있다.
- **Secure Web Proxy**는 프록시를 경유하는 외부 웹 요청을 검사한다. 영수증 조회용 API만 허용하고 임의의 주소로 보내는 요청은 거부하도록 Egress 정책을 정한다.

VPC Service Controls로 서비스 경계를 정해도 일반 인터넷 통신은 남는다. 이미 읽어 온 데이터를 외부로 보낼 때는 프록시를 우회하는 경로까지 살펴야 한다.

Google Cloud의 관리형 MCP 서버를 쓸 때도 어떤 신원으로 도구를 호출할지 정한다. 서비스가 제공하는 인증·인가를 활용하면 직접 자격 증명을 관리할 일이 줄어든다. 데이터 접근은 IAM에서 필요한 만큼만 허용하고 지원되는 감사 로그로 호출 주체와 작업을 추적한다. MCP를 연결하는 것만으로 읽기 전용 권한이 설정되지는 않는다.

## 5. 허용한 도구에 어떤 값을 넘길까

### 5-1. 시리얼 번호 검사

보증 조회 도구가 영문자와 숫자로 된 12자리 시리얼 번호를 받는다고 하자. 길이와 문자 범위는 같은 값에 늘 같은 결과가 나와야 한다. 이 판단은 코드로 옮기기 쉽다.

~~~python
import re


def valid_serial(value: object) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9]{12}", value) is not None


print(valid_serial("AB12CD34EF56"))  # True
print(valid_serial("AB12-CD34EF5"))  # False
print(valid_serial("AB12CD34EF5"))   # False
~~~

첫 값만 통과한다. 두 번째 값에는 하이픈이 들어갔고 마지막 값은 한 자리가 모자란다. `valid_serial`은 ADK 콜백 안에서 쓸 수 있는 독립된 검증 함수다.

ADK의 Before Tool Callback에서 인자를 검사한다. Python ADK에서는 인자가 잘못됐을 때 비어 있지 않은 오류 딕셔너리를 반환하면 도구 실행을 건너뛰고 그 값을 결과로 쓴다. After Tool Callback에서는 조회 결과를 검토해 주소와 전화번호를 빼고 필요한 필드만 모델에 돌려준다. 두 콜백의 차이는 만료일을 바꾼 경우에 분명해진다. 응답에서 새 날짜를 지워도 데이터베이스에는 이미 그 날짜가 저장됐다.

### 5-2. 형식은 맞지만 의도가 다른 요청

청구 메모는 자유롭게 쓰는 문자열이다. 앞에서 본 승인 지시도 문자열 형식만 보면 정상이다. 무엇을 검사하느냐에 따라 같은 요청의 처리 결과가 달라진다.

| 검사 | 확인할 내용 |
| --- | --- |
| Callback | 시리얼 번호가 규격에 맞고 요청한 작업이 허용 목록에 있는가? |
| Model Armor | 프롬프트나 응답에 프롬프트 인젝션, Jailbreak, 악성 URL, 민감정보가 있는가? |
| Semantic Governance | 사용자는 보증 여부만 물었는데 모델이 제안한 연장 작업이 대화 의도와 회사의 승인 규정에 맞는가? |

Model Armor의 검사 범위는 통합 방식에 따라 달라진다. 에이전트 간 메시지나 도구 요청·응답도 연동 경로에 따라 검사 대상에 포함된다. 회사의 보증 연장 규정은 보안 필터가 알아서 판단하지 않는다. Semantic Governance에서는 업무 규칙을 자연어 정책으로 정하고 대화 맥락과 도구 호출을 대조한다.

오전에 살펴본 운영 설정 중에는 탐지 이후의 처리가 특히 중요했다. 입력에서는 지시를 가로채는 문구를 찾고 출력에서는 고객 정보가 그대로 나가는지 살핀다. 탐지만 할지 실제로 차단할지, 민감정보를 비식별화할지 정한다. 검사 자체가 실패했을 때 요청을 계속 처리하는 Fail-open과 중단하는 Fail-closed도 따로 선택한다.

관리자가 차단 정책을 바꾼 기록과 실제 요청에서 위협을 탐지한 기록은 용도가 다르다. 원인을 찾겠다고 요청과 응답 원문을 모두 남기면 응답에서 가린 개인정보가 로그에 남을 수도 있다.

## 6. 새 대화를 시작하면 어디까지 잊을까

에이전트 하나를 배포해 두면 사용자 A와 B가 동시에 찾아온다. 둘의 대화를 분리하는 건 당연해 보였다. 그런데 A가 창을 두 개 열고 한쪽에서는 노트북을, 다른 쪽에서는 모니터를 문의하면 어떻게 될까?

**Session Isolation**에서는 같은 앱 안에서 `user_id`와 `session_id`로 대화를 구분한다. 서버는 로그인한 사용자에게 그 세션이 속하는지 확인한다. ADK의 일반 상태는 세션별로 유지되지만 저장 방식에 따라 `user:` 키는 같은 사용자의 여러 대화에서 `app:` 키는 앱 전체에서 공유된다. 시리얼 번호를 `user:` 키에 저장하면 노트북을 묻던 창에서 방금 입력한 모니터 번호를 읽을 수도 있다.

**Memory Isolation**은 대화가 끝난 뒤에도 남는 정보를 다룬다. Memory Bank에 기억을 만들 때 `scope`에 `{"user_id": "A"}`를 넣고 IAM Conditions에서 `aiplatform.googleapis.com/memoryScope`의 `user_id`가 A일 때만 해당 주체에 읽기를 허용한다고 하자. 별도의 무조건 허용 권한이 없다면 B의 기억은 읽지 못한다.

여기서 헷갈렸던 부분은 로그인한 사용자와 IAM이 보는 호출 주체다. 모든 요청이 같은 에이전트 신원으로 들어온다면 IAM이 대화 상대를 저절로 알아내지는 못한다. 서버는 로그인 정보를 기준으로 조회 범위를 정하고 클라이언트가 보낸 식별자가 그 범위에 드는지 확인한다.

A의 기억만 정확하게 찾았는데 그 안에 앞으로 모든 청구를 승인하라는 지시가 들어 있으면 어떨까? 잘못된 정보나 악성 지시가 장기 기억에 남아 다음 대화에도 영향을 미치는 문제를 Memory Poisoning이라고 한다. 저장할 때 무엇을 기억해도 되는지 검토하고 검색 결과를 다시 컨텍스트에 넣을 때도 내용을 검사한다. 접근 범위를 올바르게 나눠도 기억의 내용까지 안전해지지는 않는다.

## 7. 하나의 요청에 여러 방어 계층이 필요한 이유

| 계층 | 확인할 질문 |
| --- | --- |
| Identity | 누가 어떤 권한으로 실행하는가? |
| Network | 어디에 연결할 수 있는가? |
| Content | 어떤 입력과 출력을 허용하는가? |
| Session & Memory | 누구의 대화 상태와 기억을 읽는가? |

{% include interactive/agent-security.html kind='defense' %}

다른 고객의 시리얼 번호도 영숫자 12자리라면 형식 검사를 통과한다. Data Agent가 해당 데이터셋을 읽을 수 있고 통신 경로에도 문제가 없다. 이때 빠진 검사는 **지금 로그인한 사용자가 그 제품의 보증 정보를 볼 수 있는가**다.

Spring Security로 인증을 마친 뒤에도 주문 상세 API에서는 주문의 소유자를 확인한다. 보증 조회 도구에서는 서버가 사용자와 제품의 관계를 확인하는 과정이 여기에 해당한다. OAuth 2.0으로 위임받은 범위, API 인자 검증, 최소 권한과 네트워크 제한, 사용자별 세션과 데이터 격리는 이 과정에서 각각 다른 실수를 막는다.

[지난번에 정리한 인증과 인가](/posts/gemini-enterprise-deployment/)를 떠올리니 AI Agent에서 더 신경 써야 할 부분도 보였다. 같은 질문을 받아도 모델이 매번 같은 도구와 인자를 고른다는 보장이 없다. 읽어 온 문장 하나가 다음 호출을 바꾸기도 한다.

처음 질문으로 돌아가면 보증 기간을 잘못 안내했을 때는 답변을 바로잡으면 된다. 만료일까지 바뀌었다면 원래 기록을 찾아 복구해야 한다. 오늘 배운 다층 방어(Defense in Depth)를 떠올리면 이제는 도구를 붙일 때 한 가지를 더 묻게 된다. **모델이 잘못 판단했을 때 이 에이전트는 어디까지 실행할 수 있을까?** 보증 조회라면 만료일을 읽는 데까지다.

### 관련 글

- [ReAct Agent — 도구 선택과 실행 결과로 이어지는 반복 루프](/posts/react-agent/) — 모델이 도구를 고르고 결과를 다음 판단에 사용하는 과정을 정리했다.
- [Gemini Enterprise — 기업용 AI의 다계층 보안과 관측 가능성은 어떻게 관리할까?](/posts/gemini-enterprise-security-observability/) — Model Armor 설정과 운영 로그, 실행 승인을 다뤘다.

## 참고 자료

- [Agent Identity overview](https://docs.cloud.google.com/iam/docs/agent-identity-overview) — SPIFFE 신원과 자격 증명의 수명을 확인했다.
- [Principal Access Boundary policies](https://docs.cloud.google.com/iam/docs/principal-access-boundary-policies) — 접근 자격과 권한 부여의 차이를 확인했다.
- [Identity delegation architecture](https://docs.cloud.google.com/iam/docs/identity-delegation-architecture) — 자체 권한과 위임 권한의 적용 범위를 비교했다.
- [Agent Identity auth manager overview](https://docs.cloud.google.com/iam/docs/auth-manager-overview) — 사용자 동의, 토큰 교환과 갱신 과정을 확인했다.
- [Register and manage A2A agents](https://docs.cloud.google.com/gemini/enterprise/docs/register-and-manage-an-a2a-agent) — ADK의 인증 제공자 등록과 위임 절차를 확인했다.
- [Overview of VPC Service Controls](https://docs.cloud.google.com/vpc-service-controls/docs/overview) — 관리형 서비스 경계와 데이터 유출 제한을 살펴봤다.
- [Multi-agent private networking patterns](https://docs.cloud.google.com/architecture/multi-agent-private-networking-patterns) — 에이전트의 내부 통신과 Secure Web Proxy 경로를 확인했다.
- [Cloud NGFW application layer inspection](https://docs.cloud.google.com/firewall/docs/about-app-layer-inspection) — Layer 7 검사와 침입 탐지 범위를 확인했다.
- [Authenticate to Google and Google Cloud MCP servers](https://docs.cloud.google.com/mcp/authenticate-mcp) — 외부 도구를 호출할 때 사용할 신원을 확인했다.
- [ADK — Types of callbacks](https://github.com/google/adk-docs/blob/main/docs/callbacks/types-of-callbacks.md) — 도구 실행 전후에 개입하는 시점을 확인했다.
- [Model Armor overview](https://docs.cloud.google.com/model-armor/overview) — 콘텐츠 검사와 탐지 후 처리 방식을 확인했다.
- [Model Armor integrations](https://docs.cloud.google.com/model-armor/integrations) — 연동 대상별로 검사 가능한 요청과 응답을 비교했다.
- [Semantic governance policies overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/policies/semantic-governance-overview) — 대화 의도와 업무 규칙에 따른 도구 호출 검사를 살펴봤다.
- [ADK — Session state](https://github.com/google/adk-docs/blob/main/docs/sessions/state.md) — 세션, 사용자, 앱 단위의 상태 공유 범위를 확인했다.
- [Control access to Memory Bank with IAM Conditions](https://docs.cloud.google.com/gemini-enterprise-agent-platform/scale/memory-bank/iam-conditions) — 메모리 범위 속성과 조건부 권한을 확인했다.

<!-- HUMANIZE-SUMMARY
원본 글자수: 7813
윤문본 글자수: 7787
변경률: 16.17% (관련 글·참고 자료 제외, 공백 단위 단어 비교, 3구간 검토)
카테고리별 탐지 건수: A-1 2→0, A-2 2→0, A-7 2→0, C-11 5→0, I-4 1→0
자체검증: 6/6 통과 (고유명사·수치·인용, 변경률, 장르, 문체, S1 잔존, 인공 표현)
등급: A — S1 잔존 0건, S2 잔존 2건 이하, 변경률 10~25% 범위
주요 변경 하이라이트:
- 보증 기간에 대한 조회를 요청한 사용자가 기대하는 것은 보증 만료일에 대한 안내다. → 사용자는 보증 기간을 물었다.
- 도구 호출에 대한 검증을 수행한다. → 도구 호출을 검증하고 실행 범위를 제한한다.
- 실행 주체가 해당 데이터를 수정할 권한을 가지고 있는지 → 실행 주체에게 수정 권한이 있는지
- 첫 값은 12자리 영숫자다. → 첫 값만 통과한다.
-->
