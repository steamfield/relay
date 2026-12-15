// Board helpers. data-fig renders one figure. data-page renders a figure or a baseline image
// inside the same simulated host page, so every candidate sits in identical surrounding content.
(function () {
  const COPY = {
    rr: ['rr', 'How rr shares your hosts', 'Every call to rr is its own process on your laptop. There is no server and no queue to configure. A process that wants a host tries to take its lock over SSH.', 'Agents that arrive while the locks are held wait on the laptop and retry.'],
    foreman: ['foreman', 'How Foreman supervises delegates', 'Claude Code starts each delegate in its own worktree through the Foreman daemon. The daemon keeps one row per worktree.', 'A question from one delegate never stops the others.'],
    billing: ['Acme docs', 'How a monthly statement is produced', 'The billing dashboard first checks whether the statement already exists. A missing statement is queued.', 'A download opens only when the receipt service has both the file and the audit record.'],
    checkout: ['Acme docs', 'How an order is saved', 'Checkout sends the order to the Orders API, which writes it to the order store and waits for the confirmation.', 'The API never reports success before the store confirms.'],
  };
  document.fonts.ready.then(() => {
    document.querySelectorAll('[data-page]').forEach((el) => {
      const o = JSON.parse(el.dataset.page), c = COPY[o.kind], phone = o.w <= 400;
      el.classList.add('mockpage'); if (phone) el.classList.add('page-phone');
      el.style.width = o.w + 'px';
      el.innerHTML = `<div class="host-nav"><b>${c[0]}</b><span>Docs</span><span>Blog</span><span>Install</span></div><article class="host-article"><h1>${c[1]}</h1><p>${c[2]}</p><div class="host-slot"></div><p>${c[3]}</p></article>`;
      const slot = el.querySelector('.host-slot'), inner = o.w - (phone ? 32 : 48);
      if (o.img) slot.innerHTML = `<img src="${o.img}" style="width:${o.imgw || Math.min(inner, 680)}px;border:0;border-radius:0" alt="${o.alt || ''}">`;
      else { slot.dataset.fig = JSON.stringify(Object.assign({ w: Math.min(inner, o.col || 680) }, o.fig)); }
    });
    document.querySelectorAll('[data-fig]').forEach((el) => {
      const o = JSON.parse(el.dataset.fig);
      if (!o.w) o.w = el.closest('.phone') ? (el.closest('.w320') ? 288 : 328) : 1120;
      try { Relay.figure(el, o); } catch (e) { el.textContent = 'render error: ' + e.message; console.error(e); }
    });
    document.dispatchEvent(new Event('relay-ready'));
    document.documentElement.dataset.ready = '1';
  });
})();
