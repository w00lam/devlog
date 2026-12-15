(() => {
  for (const root of document.querySelectorAll('[data-adk]')) {
    const panels = [...root.querySelectorAll('[data-info]')];
    const nodes = root.querySelector('.agent-flow__nodes').children;
    const edges = root.querySelectorAll('[data-nodes]');
    const moves = root.querySelectorAll('[data-move]');
    let current = 0;

    function show(index) {
      current = index;
      panels.forEach((panel, i) => {
        if (i === index) panel.removeAttribute('aria-hidden');
        else panel.setAttribute('aria-hidden', 'true');
      });

      if (edges.length) {
        Array.from(nodes).forEach((node, i) => node.setAttribute('aria-pressed', i === index));
        edges.forEach((edge) => {
          edge.toggleAttribute('data-active', edge.dataset.nodes.split(' ').includes(String(index)));
        });
        return;
      }

      const active = panels[index].dataset.info.split(' ').map(Number);
      Array.from(nodes).forEach((node, i) => node.toggleAttribute('data-active', active.includes(i)));
      root.querySelector('[data-count]').textContent = `${index + 1} / ${panels.length}`;
      moves.forEach((button) => {
        const next = index + Number(button.dataset.move);
        button.disabled = next < 0 || next >= panels.length;
      });
    }

    root.querySelectorAll('[aria-pressed]').forEach((button, i) => {
      button.addEventListener('click', () => show(i));
    });
    moves.forEach((button) => {
      const offset = Number(button.dataset.move);
      button.addEventListener('click', () => show(offset ? current + offset : 0));
    });
    show(0);
  }
})();
