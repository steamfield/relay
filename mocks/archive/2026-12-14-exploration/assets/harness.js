// Renders one figure from URL parameters. See the comment in figure.html.
(function () {
  const q = new URLSearchParams(location.search);
  const scene = q.get('scene') || 'rr';
  const page = q.get('page') || 'bare';
  const theme = q.get('theme') || 'light';
  document.documentElement.dataset.theme = theme;
  const root = document.getElementById('root');
  const COPY = {
    rr: ['How rr shares your hosts', 'Every call to rr is its own process on your laptop. There is no server and no queue to configure. A process that wants a host tries to take its lock over SSH, and a parallel run keeps every lock it took until its last task finishes.', 'Agents that arrive while the locks are held do not fail. They wait on the laptop and retry, so the first one to retry after a release gets the first free host.'],
    foreman: ['How Foreman supervises delegates', 'Claude Code starts each delegate in its own worktree through the Foreman daemon. The daemon keeps one row per worktree, so a question from one delegate never stops the others.', 'When a delegate needs an answer, Foreman holds the question, passes it to Claude and delivers the answer back to the same worktree.'],
    billing: ['How a monthly statement is produced', 'The billing dashboard first checks whether the statement already exists. A missing statement is queued, and the PDF and the audit record are prepared independently.', 'A download opens only when the receipt service has both the stored file and the audit record.'],
    checkout: ['How an order is saved', 'Checkout sends the order to the Orders API, which writes it to the order store and waits for the confirmation before it answers.', 'If the write is slow the API keeps waiting. It never reports success before the store confirms.'],
  };
  const key = Object.keys(COPY).find((k) => scene.startsWith(k)) || 'checkout';
  const copy = COPY[key];
  let host = root;
  document.body.classList.add('page-' + page);
  if (page === 'article' || page === 'phone' || page === 'wide') {
    root.innerHTML = `<div class="host-nav"><b>${key === 'rr' ? 'rr' : key === 'foreman' ? 'foreman' : 'Acme docs'}</b><span>Docs</span><span>Blog</span><span>Install</span></div><article class="host-article"><h1>${copy[0]}</h1><p>${copy[1]}</p><div class="host-slot"></div><p>${copy[2]}</p><p class="host-more">The sections below cover configuration, host order and what happens when a host is unreachable.</p></article>`;
    host = root.querySelector('.host-slot');
    if (q.get('top')) { root.querySelector('.host-nav').remove(); root.querySelector('h1').remove(); root.querySelector('p').remove(); }
  }
  const run = () => {
    const w = +(q.get('w') || Math.floor(host.getBoundingClientRect().width));
    window.__fig = Relay.figure(host, {
      scene, w, treat: q.get('treat') || 'A', step: q.get('step') || undefined, t: q.get('t') !== null ? +q.get('t') : undefined,
      mode: q.get('mode') || undefined, theme, gray: q.get('gray') === '1', chrome: q.get('chrome') !== '0', live: q.get('live') === '1',
      transcript: q.get('transcript') || undefined, focus: q.get('focus') || undefined, panel: q.get('panel') || undefined,
      plain: q.get('plain') === '1', ids: q.get('ids') === '1', key: q.get('key') === '1', proposal: q.get('proposal') === '1', facts: q.get('facts') === '1', quiet: q.has('quiet') ? q.get('quiet') === '1' : undefined, near: q.has('near') ? q.get('near') === '1' : undefined, more: q.get('more') === '1', expanded: q.get('expanded') === '1', force: q.get('o') ? { o: q.get('o') } : undefined,
    });
    if (q.get('sticky') === '0') document.body.classList.add('no-sticky');
    const sc = q.get('scroll');
    if (sc === 'stageEnd') { const r = document.querySelector('.relay-stage').getBoundingClientRect(); window.scrollTo(0, r.bottom + window.scrollY - window.innerHeight + 76); }
    else if (sc) window.scrollTo(0, +sc);
    document.documentElement.dataset.ready = '1';
  };
  document.fonts.ready.then(run);
})();
