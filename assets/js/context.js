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

  for (const root of document.querySelectorAll('[data-context]:not([data-ready])')) {
    const find = (selector) => root.querySelector(selector);
    const select = find('select');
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
      const mode = select.selectedIndex;
      if (lines.length) return compare(mode);
      const isMemory = scopes.length > 0;
      const data = isMemory ? memory(step, mode) : call(step, mode);
      values.forEach((value, i) => {
        value.textContent = data[i] || '—';
        value.parentElement.toggleAttribute('data-active', !isMemory && [0, 2, 4, 0, 3, 5][step - 1] === i);
        value.parentElement.scrollTop = 0;
      });
      let summary = steps[step - 1].textContent;
      if (isMemory) {
        if (step === 5) summary = mode ? 'MemoryService로 선호도를 추출해 저장한다.' : 'SessionService에 사용자 설정을 기록한다.';
        if (step === 8) summary = (mode ? '기억을 검색해' : '사용자 설정을 읽어') + ' B의 질문에 보탠다.';
        scopes.forEach((button, i) => button.setAttribute('aria-pressed', i === selected));
        find('[data-description]').textContent = scopes[selected]?.dataset.scope || '';
      }
      note.textContent = step + '단계 · ' + summary;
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
        select.selectedIndex = 0;
        step = first;
      } else step += offset;
      render();
    }));
    find('[data-add]')?.addEventListener('click', () => {
      step++;
      render();
    });
    select.addEventListener('change', render);
    render();
    root.dataset.ready = 'true';
  }
})();
