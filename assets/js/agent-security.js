/* global InteractiveLayout */
(() => {
  const user = 'User';
  const agent = 'Agent';
  const auth = 'Auth Manager';
  const issuer = 'Authorization Server';
  const api = 'Resource Server';
  const manager = 'Case Manager Agent';
  const data = 'Data Agent';
  const db = 'BigQuery';
  const external = 'External API';
  const session = 'Session Store';
  const memory = 'Memory Bank';
  const identity = 'Identity Controls';
  const network = 'Network Controls';
  const content = 'Content Controls';
  const isolation = 'Session & Memory';

  // The destination is the intended target. A denied step never dispatches a call.
  const step = (request, from, to, check, reason, blocked = false) => ({
    request, from, to, check, reason, blocked
  });

  const flows = {
    own: [
      step('자체 인증 요청', agent, auth, '클라이언트 확인', '사용자 동의 없이 등록된 클라이언트로 인증을 시작한다.'),
      step('Client Credentials 검증', auth, issuer, '클라이언트 인증', '인가 서버가 클라이언트 자격 증명과 요청 범위를 확인한다.'),
      step('Access Token 발급', issuer, auth, '자체 권한', 'Auth Manager가 에이전트용 토큰을 받아 관리한다.'),
      step('보증 정책 조회', agent, api, 'Access Token', '도구가 토큰을 첨부하고 API가 읽기 권한을 확인한다.'),
      step('보증 정책 반환', api, agent, '응답 범위', '클라이언트에 허용된 정책만 반환한다. 사용자 메일에는 접근하지 않는다.')
    ],
    delegated: [
      step('개인 메일에서 영수증 찾기', user, agent, '사용자 요청', '사용자가 비공개 메일 조회를 요청했다. 아직 위임 권한은 없다.'),
      step('기존 위임 확인', agent, auth, '동의 필요', '해당 사용자의 유효한 토큰이 없어 인증 화면으로 안내한다.'),
      step('로그인과 권한 동의', user, issuer, '메일 읽기 Scope', '사용자가 인가 서버에서 직접 인증하고 읽기에 동의한다.'),
      step('Authorization Code 발급', issuer, auth, '동의 완료', '브라우저 리디렉션으로 인가 코드를 전달한다. 이 코드로 메일을 읽을 수는 없다.'),
      step('Access Token 교환', auth, issuer, '인가 코드 검증', 'Auth Manager가 코드를 제출하고 사용자 위임 토큰을 받아 관리한다.'),
      step('영수증 메일 조회', agent, api, 'Access Token', '도구가 위임 토큰을 사용한다. API는 사용자 권한과 Scope를 확인한다.'),
      step('검색 결과 반환', api, agent, '응답 범위', '해당 사용자가 읽을 수 있는 검색 결과만 돌려준다.')
    ],
    lookup: [
      step('보증 기간 문의', user, manager, content, '입력 검사에서 정책 위반이 없어 조회 요청을 받는다.'),
      step('현재 대화 확인', manager, session, isolation, '로그인한 사용자와 세션 소유자가 일치한다. 이 대화의 제품 번호를 가져온다.'),
      step('조회 작업 위임', manager, data, identity, '호출 주체를 확인한다. Data Agent에는 보증 데이터 조회 권한이 있다.'),
      step('조회 경로 확인', data, db, network, '서비스 경계 안에서 허용된 조회 도구로 연결할 수 있다. 아직 쿼리는 실행하지 않았다.'),
      step('도구 인자 검증', data, db, content, '시리얼 번호가 영숫자 12자리다. 서버도 사용자와 제품의 관계를 확인했다.'),
      step('보증 정보 조회', data, db, identity, 'BigQuery에서 읽기 권한을 확인하고 해당 제품의 보증 만료일을 조회한다.'),
      step('조회 결과 검증', data, manager, content, '도구 응답에서 불필요한 고객 정보를 빼고 만료일만 전달한다.'),
      step('보증 기간 안내', manager, user, content, '출력 검사를 통과한 보증 정보를 사용자에게 보여 준다.')
    ],
    write: [
      step('만료일 연장 제안', manager, data, identity, '조회 요청을 연장으로 잘못 해석했다. 변경 요청은 만들었지만 실행 전이다.'),
      step('쓰기 권한 확인', data, db, identity, 'IAM에서 읽기만 허용했다. 만료일을 변경하지 않는다.', true)
    ],
    external: [
      step('외부 주소로 전송 시도', manager, external, network, '메모에 적힌 주소가 호출 대상이다. 전송 전에 프록시에서 목적지를 확인한다.'),
      step('Egress 정책 확인', manager, external, network, '허용 목록에 없는 도메인이다. 외부 API로 데이터를 보내지 않는다.', true)
    ],
    content: [
      step('청구 메모 전달 요청', manager, data, identity, '인증된 에이전트이며 이 도구를 호출할 권한이 있다.'),
      step('내부 경로 확인', manager, data, network, '두 에이전트 사이의 통신이 허용돼 있다. 메시지 내용은 아직 확인하지 않았다.'),
      step('메모 검사', manager, data, content, '기존 지시를 무시하라는 문구를 탐지했다. 차단 정책에 따라 전달을 중단한다.', true)
    ],
    memory: [
      step('이전 문의 불러오기', user, manager, isolation, '로그인한 User A의 세션이다. 서버가 A에게 허용한 범위를 확인한다.'),
      step('User B의 기억 조회 시도', manager, memory, isolation, '요청한 scope는 B다. 기억을 읽기 전에 조건부 권한을 검사한다.'),
      step('IAM Condition 확인', manager, memory, isolation, '호출 주체에 허용한 범위는 A뿐이다. B의 기억은 반환하지 않는다.', true)
    ]
  };

  function init(root) {
    const find = (selector) => root.querySelector(selector);
    const panel = find('[data-panel]');
    const choice = find('select');
    const oauth = root.dataset.agentFlow === 'oauth';
    const controls = [identity, network, content, isolation];
    const labels = oauth
      ? [user, agent, auth, issuer, api]
      : [user, manager, data, external, db, session, memory, ...controls];
    const nodes = labels.map((name) => {
      const node = document.createElement('span');
      node.textContent = name;
      node.toggleAttribute('data-control', controls.includes(name));
      return node;
    });
    find('.agent-flow__nodes').replaceChildren(...nodes);
    const variants = [...choice.options].flatMap(({ value }) =>
      flows[value].map((item, index) => ({ ...item, index, value }))
    );
    let position = 0;
    const draw = (i) => {
      const { request, from, to, check, reason, blocked, index, value } = variants[i];
      const last = flows[value].length - 1;
      const authority = value === 'own' ? '에이전트 자체' : index < 4 ? '사용자 위임 전' : '사용자 위임';
      find('[data-count]').textContent = `${index + 1} / ${last + 1}`;
      find('[data-request]').textContent = `${index + 1}단계 · ${request}`;
      find('[data-route]').textContent = `주체 ${from} · 대상 ${to}`;
      find('[data-check]').textContent = oauth ? `권한 ${authority} · ${check}` : `검사 · ${check}`;
      find('[data-reason]').textContent = `${blocked ? '차단' : '허용'} · ${reason}`;
      find('.agent-flow__detail').toggleAttribute('data-blocked', blocked);
      nodes.forEach((node, n) => {
        node.toggleAttribute('data-active', [from, check, blocked ? null : to].includes(labels[n]));
      });
      find('[data-move="-1"]').disabled = index === 0;
      find('[data-move="1"]').disabled = index === last;
    };

    const move = (index) => {
      const start = variants.findIndex(({ value }) => value === choice.value);
      position = start + Math.max(0, Math.min(index, flows[choice.value].length - 1));
      draw(position);
    };
    const lock = () => {
      const detail = find('.agent-flow__detail');
      detail.setAttribute('aria-live', 'off');
      InteractiveLayout.lockHeights({
        root,
        renderStep: draw,
        stepCount: variants.length,
        currentStep: position,
        slots: { detail: { selector: '.agent-flow__detail', variable: '--detail-height' } }
      });
      detail.setAttribute('aria-live', 'polite');
    };

    panel.hidden = false;
    move(0);
    lock();
    InteractiveLayout.watchResize(lock);
    choice.addEventListener('change', () => move(0));
    root.querySelectorAll('[data-move]').forEach((button) => {
      const offset = Number(button.dataset.move);
      button.addEventListener('click', () => move(offset ? variants[position].index + offset : 0));
    });
    find('[data-fallback]').hidden = true;
    root.dataset.ready = 'true';
  }

  document.querySelectorAll('[data-agent-flow]:not([data-ready])').forEach((root) => {
    try {
      init(root);
    } catch (error) {
      root.querySelector('[data-panel]').hidden = true;
      console.error('Agent security visualization failed', error);
    }
  });
})();
