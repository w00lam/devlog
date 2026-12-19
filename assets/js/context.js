(() => {
  function call(step, mode) {
    const question = 'Redis가 뭐야?';
    const style = '짧게 답해 줘';
    const answer = mode ? 'Redis는 메모리 기반 데이터 저장소다.' :
      'Redis는 메모리에 데이터를 저장한다. 캐시나 세션 저장소로도 쓴다.';
    return [
      step < 4 ? style : question,
      ['첫 요청 전달', '기록 저장', '대기', '새 질문 수신', '입력 구성', '답변 전달'][step - 1],
      step >= 2 && '짧게 답해 줘 → 알겠습니다.',
      step < 3 ? style : step >= 5 && (mode ? style + ' · ' + question : question),
      step < 3 ? '첫 호출' : step === 6 ? '두 번째 호출' : '첫 호출 종료',
      step === 2 ? '알겠습니다.' : step === 6 && answer
    ];
  }

  function memory(step, mode) {
    return [
      step >= 3 && '#8492 문의 · 짧게 답해 줘',
      step >= 4 && '#8492 · 확인 중',
      step >= 5 && !mode && 'user:response_style = 간결',
      step >= 5 && mode && '짧은 답변 선호',
      step < 6 ? '시작 전' : step === 6 ? '기록 없음' : '반품 기한 질문',
      step < 6 ? '시작 전' : '작업 값 없음',
      step >= 7 ? '반품 기한 질문' + (step === 8 ? ' · 짧게 답해 줘' : '') : 'B 호출 전'
    ];
  }

  // Rebuild each frame from the selected step so going back also undoes writes.
  function generation(step) {
    return {
      cells: [
        '저는 Java 개발자입니다.\n답변은 간결하게 해 주세요.\n오늘 날씨가 좋네요.',
        step >= 2 && '선택 · 직업과 선호도\n제외 · 날씨 인사',
        step >= 3 && 'Java 개발자\n간결한 답변 선호',
        step >= 4 && '자세한 설명 선호',
        step >= 5 && '추가 · Java\n갱신 · 답변 길이',
        step >= 6 ? 'Java 개발자\n간결한 답변 선호' : '저장 전'
      ],
      active: [step - 1]
    };
  }

  function revision(step) {
    const changed = step >= 5;
    return {
      cells: [
        changed ? '간결한 설명' : '자세한 설명',
        'Java · 유지',
        step >= 2 && '앞으로는 간결하게',
        step >= 4 && '충돌 · 자세히 → 간결하게',
        changed && 'v1 · 자세히',
        changed ? 'v2 · 간결하게' : 'v1 · 자세히'
      ],
      active: [[0, 1], [2], [0], [3], [0, 5], [4, 5]][step - 1]
    };
  }

  function timing(step, mode) {
    const skip = mode === 2;
    const searched = step >= (mode ? 3 : 2);
    const notes = skip
      ? ['모델이 바로 답할 수 있다고 판단한다.', '도구를 부르지 않아 선호도를 읽지 못했다.', '질문만 보고 답한다.', '답변 길이에 관한 부탁이 빠질 수 있다.']
      : ['모델이 답변 스타일을 확인하기로 한다.', 'Memory Tool로 선호도를 찾는다.', '도구 결과를 넣고 모델을 다시 호출한다.'];
    return {
      cells: [
        'Redis가 뭐야?',
        step >= 2 && ['먼저 검색', '모델 판단 · 검색 필요', '모델 판단 · 바로 답변'][mode],
        searched && (skip ? '생략' : '간결한 답변 선호'),
        step >= (mode ? 4 : 3) && (skip ? '질문만 전달' : '질문 + 선호도'),
        step >= 4 ? (skip ? '길이 지정 없음' : '짧게 설명') : mode && step >= 2 && '검색 여부 판단',
        step === 5 && (skip ? 'Redis는 메모리에 데이터를 둔다. 캐시로도 쓴다.' : 'Redis는 메모리 기반 저장소다.')
      ],
      active: (mode ? [[0], [1], [2], [3, 4], [5]] : [[0], [2], [3], [4], [5]])[step - 1],
      note: mode && notes[step - 2]
    };
  }

  function injection(step, mode) {
    const destinations = ['시스템 지침', '이전 대화 요약', '도구 결과', '시스템 지침 + 도구 결과'];
    const style = '짧게 답변';
    const both = style + ' · Java';
    return {
      cells: [
        'Redis 예제도 보여 줘.',
        step >= 2 && [both, both, '도구 조회 · ' + both, '도구 조회 · Java'][mode],
        step >= 3 && [both, '기본 지침', '기본 지침', style][mode],
        step >= 3 && ['추가 없음', '이전 대화 · ' + both, '도구 결과 · ' + both, '도구 결과 · Java'][mode],
        step >= 4 && destinations[mode] + ' + 질문',
        step === 5 && 'Java에서 값 저장\njedis.set("k", "v");'
      ],
      active: [[0], [1], [[2], [3], [3], [2, 3]][mode], [4], [5]][step - 1],
      note: step === 3 && [
        '두 항목을 시스템 지침에 넣는다.',
        '이전 대화에서 가져온 정보라고 밝혀 대화 이력에 넣는다.',
        '두 항목을 도구 결과로 대화 이력에 넣는다.',
        '답변 길이는 지침에 미리 넣고 언어만 도구로 찾는다.'
      ][mode]
    };
  }

  const shipping = '배송이 언제 시작되나요?';
  const extra = '취소하려는 건 아니고 배송이 언제 시작되는지 궁금해요.';

  function checks(step) {
    const json = (category) => JSON.stringify({ orderId: '12345', category });
    const baseline = json('DELIVERY');
    return {
      cells: [
        '주문번호 12345인데 ' + shipping,
        baseline,
        step === 2 ? baseline.slice(0, -1) : step === 4 ? json('REFUND') : baseline,
        step === 2 ? '실패 · JSON 파싱 오류' : '통과 · 필드와 타입 일치',
        step === 3 ? '실패 · 3초' : '통과 · 1초',
        ['통과 · DELIVERY', '평가 불가 · 파싱 실패', '통과 · DELIVERY', '실패 · REFUND'][step - 1]
      ],
      active: step === 1 ? [3, 4, 5] : [step + 1]
    };
  }

  function coverage(step) {
    const example = (question, answer) => question + '\n기대 ' + answer +
      (step >= 2 ? '\n기존 ' + answer + '\n신규 ' + answer : '');
    return {
      cells: [
        example(shipping, 'DELIVERY'),
        example('주문을 취소하고 싶어요.', 'CANCEL'),
        example('환불은 언제 되나요?', 'REFUND'),
        step >= 3 && extra + '\n기대 DELIVERY',
        step >= 2 && '기존 3/3 · 신규 3/3',
        step >= 4 && '기존 DELIVERY\n신규 CANCEL'
      ],
      active: [[0, 1, 2], [4], [3], [5], [4, 5]][step - 1]
    };
  }

  function routes(step, mode) {
    const hidden = mode === 1;
    const notes = hidden
      ? ['사용자 A가 배송을 묻는다.', '같은 요청을 복사한다.', '각자 답한다. 기존 답은 새 답을 기다리지 않고 보낼 수 있다.', '새 답은 평가에만 쓴다.', '담당자가 로그에서 같은 요청의 두 답을 대조한다.']
      : ['테스트 사용자 A가 배송을 묻는다.', '두 모델에 같은 문장을 보낸다.', '각 모델이 문의를 요약한다.', '평가 화면에 두 요약을 나란히 놓는다.', 'A가 더 구체적인 두 번째 요약을 골랐다고 하자.'];
    return {
      cells: [
        ['A · 배송 시점\nB · 주문 취소', 'A · 배송 시점', 'UAT 담당자 A\n배송 시점'][mode],
        step >= 2 && (mode ? 'A → 기존\nA → 신규' : 'A → 대조군\nB → 실험군'),
        step >= 3 && (mode ? 'A → 배송 문의' : 'A → DELIVERY'),
        step >= 3 && ['B → CANCEL', 'A → 발송 시점 문의', 'A → 발송 시점 문의'][mode],
        step >= 4 && ['기존 → A\n신규 → B', '기존 → A\n신규 미노출', '두 답 → A\n① 배송 문의\n② 발송 시점 문의'][mode],
        step >= 4 && ['그룹별 수정 기록', '기존 + 신규\n→ 평가 전용', step === 5 ? '선호 → ②' : '선택 대기'][mode],
        step === 5 && ['서비스 분석자', '응답 검토자', 'UAT 담당자 A'][mode],
        step === 5 && ['그룹별 수정률', '두 요약의 구체성', '①과 ②의 선호도'][mode]
      ],
      active: [[0], [1], [2, 3], [4, 5], [6, 7]][step - 1],
      note: mode && notes[step - 1]
    };
  }

  function diagnosis(step) {
    return {
      cells: [
        step >= 3 ? '4개 · A B C + D\nD 기대 DELIVERY' : '3개 · A B C',
        step >= 2 && extra + '\n기대 DELIVERY → 출력 CANCEL',
        '3/3 · A B C 통과',
        step >= 4 ? '3/4 · A B C 통과\nD 실패 · CANCEL' : step === 3 && '채점 전',
        step >= 5 && '4/4 · A B C 통과\nD 통과 · DELIVERY',
        step === 6 && '검증 중 · 결과 미정'
      ],
      active: [[0, 2], [1], [0], [3], [4], [5]][step - 1]
    };
  }

  function climb(step, mode) {
    return {
      cells: [
        '90건 · 2.5초\n평균 10원',
        step >= 2 && '화요일 → 누락\n월요일 안내',
        step >= 3 && (mode ? '지시가 모호함' : '입력에 날짜 없음'),
        step >= 4 && (mode ? 'Prompt\n예외 지시 추가' : 'Context\n두 필드 복원'),
        step >= 5 && (step === 5 ? '100건 재평가' : mode ? '91건 · 2.6초\n평균 11원' : '97건 · 2.6초\n평균 11원'),
        step === 7 && (mode ? '되돌리기' : '유지')
      ],
      active: [[0], [1], [2], [3], [4], [0, 4], [5]][step - 1],
      note: step === 7 && (mode ? '정답이 4건 부족하다. 지시를 되돌리고 입력을 살펴본다.' : '세 기준을 충족했고 일반 주문도 그대로 맞혔다. 다음 실험의 기준으로 삼는다.')
    };
  }

  function layers(step, mode) {
    const target = [2, 3, 4, 5][mode];
    const cells = ['추론 수준', '지시와 예시', '도구 설명', '검색 조건', '종료 조건', '외부 응답'];
    cells[target] = '우선 확인\n' + cells[target];
    return { cells, active: [target] };
  }

  function tradeoffs(step, mode) {
    const [quality, time, cost] = [[98, 4, 16], [87, 2, 8], [96, 3, 12]][mode];
    const pass = (ok) => ok ? '충족' : '미달';
    return {
      cells: [
        `90 → ${quality}건\n95건 이상 · ${pass(quality >= 95)}`,
        `2.5 → ${time}초\n3초 이하 · ${pass(time <= 3)}`,
        `10 → ${cost}원\n12원 이하 · ${pass(cost <= 12)}`
      ],
      active: []
    };
  }

  function capacity(step, mode) {
    const reserved = [3, 6, 9][mode];
    const bars = [4, 9, 6, 5].map((load) => {
      const used = Math.min(load, reserved);
      return [used, load - used, reserved - used];
    });
    return {
      cells: bars.map(([used, extra, idle]) =>
        `수요 ${used + extra} · PT ${used}\nPayGo ${extra} · 유휴 ${idle}`),
      bars,
      active: []
    };
  }

  const lifecycle = { generation, revision, timing, injection, checks, coverage, routes, diagnosis,
    climb, layers, tradeoffs, capacity };

  for (const root of document.querySelectorAll('[data-context]:not([data-ready])')) {
    const find = (selector) => root.querySelector(selector);
    const select = find('select');
    const evaluation = find('fieldset');
    const scenarios = evaluation?.hasAttribute('data-scenarios');
    const hypothesis = root.dataset.context === 'climb';
    const note = find('[data-note]');
    const lines = [...root.querySelectorAll('[data-line]')];
    const steps = find('template').content.children;
    const values = root.querySelectorAll('[data-value]');
    const scopes = root.querySelectorAll('[data-scope]');
    const moves = root.querySelectorAll('[data-move]');
    const first = lines.length ? 3 : 1;
    let step = first;
    let selected = -1;

    function compare(mode) {
      lines.forEach((line, i) => (line.hidden = i >= step));
      const history = lines.slice(0, step).map((line) => line.textContent);
      const context = ['시스템 지침 · 식당 추천', '현재 요청 · 숙소 근처 저녁', 'State · 해산물 제외', '검색한 기억 · 짧은 답변 선호'];
      if (!mode) context.push(...history);
      if (mode === 1) context.push('요약 · 일본 3박 4일, 100만 원, 교토역 앞 숙소', history.at(-1));
      if (mode === 2) context.push('숙소 · 교토역 앞');
      values[0].textContent = context.join('\n');
      find('progress').value = context.length;
      find('[data-count]').textContent = step + '건';
      find('[data-add]').disabled = step === lines.length;
      note.textContent = [
        '전체 기록을 보낸다. 대화가 늘면 입력도 커진다.',
        '최근 한 건과 요약만 보낸다. 요약에서 빠진 해산물 조건은 State에서 가져왔다.',
        '숙소 위치만 골랐다. 예산 변경액을 묻는다면 처음 금액도 필요하다.'
      ][mode] + ' 원본 ' + step + '건 유지.';
      for (const cell of root.querySelectorAll('.context-grid > div')) {
        cell.scrollTop = step > first && cell === lines[0].parentElement ? cell.scrollHeight : 0;
      }
    }

    function render() {
      if (scenarios) select.selectedIndex = step - 1;
      if (hypothesis) select.disabled = step !== 3;
      const mode = select?.selectedIndex ?? 0;
      if (lines.length) return compare(mode);
      const isMemory = scopes.length > 0;
      const frame = lifecycle[root.dataset.context]?.(step, mode);
      const data = frame?.cells ?? (isMemory ? memory(step, mode) : call(step, mode));
      values.forEach((value, i) => {
        value.textContent = data[i] || '—';
        if (root.dataset.context === 'checks' && i >= 3) value.dataset.result = data[i].split(' · ')[0];
        if (frame?.bars) {
          [...value.nextElementSibling.children].forEach((part, j) => {
            part.style.width = frame.bars[i][j] / 9 * 100 + '%';
          });
        }
        const active = frame ? frame.active.includes(i) : !isMemory && [0, 2, 4, 0, 3, 5][step - 1] === i;
        value.parentElement.toggleAttribute('data-active', active);
        value.parentElement.scrollTop = 0;
      });
      let summary = frame?.note || steps[step - 1].textContent;
      if (isMemory) {
        if (step === 5) summary = mode ? 'MemoryService로 선호도를 추출해 저장한다.' : 'SessionService에 사용자 설정을 기록한다.';
        if (step === 8) summary = (mode ? '기억을 검색해' : '사용자 설정을 읽어') + ' B의 질문에 보탠다.';
        scopes.forEach((button, i) => button.setAttribute('aria-pressed', i === selected));
        find('[data-description]').textContent = scopes[selected]?.dataset.scope || '';
      }
      note.textContent = (scenarios ? select.value : step + '단계') + ' · ' + summary;
      note.parentElement.scrollTop = 0;
      find('[data-count]').textContent = step + ' / ' + steps.length;
      moves.forEach((button) => {
        const next = step + Number(button.dataset.move);
        button.disabled = next < 1 || next > steps.length;
      });
    }

    scopes.forEach((button, i) => button.addEventListener('click', () => {
      selected = i;
      render();
    }));
    moves.forEach((button) => button.addEventListener('click', () => {
      const offset = Number(button.dataset.move);
      if (!offset) {
        selected = -1;
        if (select) select.selectedIndex = 0;
        step = first;
      } else step += offset;
      render();
    }));
    find('[data-add]')?.addEventListener('click', () => {
      step++;
      render();
    });
    select?.addEventListener('change', () => {
      if (evaluation && !hypothesis) step = scenarios ? select.selectedIndex + 1 : first;
      render();
    });
    if (evaluation && select) select.selectedIndex = 0;
    render();
    if (evaluation) evaluation.disabled = false;
    root.dataset.ready = 'true';
  }
})();
