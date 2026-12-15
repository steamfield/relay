// Disposable RFC 007 harness. Renders from the same model the tests read.
// Layout is a placeholder (RFC 001 owns geometry); controls, focus and history are the subject.
import { buildModel, breadcrumb, outlineTree, ancestors, partLabel, opensTo } from '../src/model.mjs';
import { Navigator } from '../src/nav.mjs';

const ENTRANCE_MS = 240;
const reg = { timers: new Set(), raf: new Set(), listeners: [], errors: [], announcements: [] };
window.addEventListener('error', (e) => reg.errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => reg.errors.push(String(e.reason)));

const later = (fn, ms) => { const id = setTimeout(() => { reg.timers.delete(id); fn(); }, ms); reg.timers.add(id); return id; };
const cancel = (id) => { clearTimeout(id); reg.timers.delete(id); };
const listen = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); reg.listeners.push([target, type, fn, opts]); };

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
}

// ---- placeholder layered layout -------------------------------------------------
function layout(view, W, narrow) {
  const nodeW = narrow ? 104 : 136, nodeH = 58, gx = 14, gy = 34, pad = 12;
  const ids = [...view.graph.nodes.keys()];
  const out = new Map(ids.map((i) => [i, []]));
  view.graph.edges.forEach((e) => out.get(e.from).push(e.to));
  const st = new Map(), back = new Set();
  const dfs = (u) => { st.set(u, 1); for (const v of out.get(u)) { if (st.get(v) === 1) back.add(`${u}>${v}`); else if (!st.get(v)) dfs(v); } st.set(u, 2); };
  ids.forEach((i) => { if (!st.get(i)) dfs(i); });
  const rank = new Map(ids.map((i) => [i, 0]));
  for (let k = 0; k < ids.length; k++) {
    let ch = false;
    for (const e of view.graph.edges) if (!back.has(`${e.from}>${e.to}`) && rank.get(e.to) < rank.get(e.from) + 1) { rank.set(e.to, rank.get(e.from) + 1); ch = true; }
    if (!ch) break;
  }
  const cap = Math.max(1, Math.floor((W - 2 * pad - 12) / (nodeW + gx)));
  const byRank = new Map();
  ids.forEach((i) => { const r = rank.get(i); (byRank.get(r) || byRank.set(r, []).get(r)).push(i); });
  const pos = new Map();
  let row = 0;
  for (const r of [...byRank.keys()].sort((a, b) => a - b)) {
    const list = byRank.get(r);
    for (let i = 0; i < list.length; i += cap) {
      const chunk = list.slice(i, i + cap);
      const x0 = Math.max(pad, (W - (chunk.length * nodeW + (chunk.length - 1) * gx)) / 2);
      chunk.forEach((id, j) => pos.set(id, { x: x0 + j * (nodeW + gx), y: pad + 16 + row * (nodeH + gy), w: nodeW, h: nodeH }));
      row++;
    }
  }
  const groups = view.graph.groups.map((g) => {
    const ps = [...g.members].map((m) => pos.get(m)).filter(Boolean);
    const x = Math.min(...ps.map((p) => p.x)) - 6, y = Math.min(...ps.map((p) => p.y)) - 16;
    return { g, x, y, w: Math.max(...ps.map((p) => p.x + p.w)) + 6 - x, h: Math.max(...ps.map((p) => p.y + p.h)) + 6 - y };
  });
  return { pos, groups, height: pad + 16 + row * (nodeH + gy) + 6, back };
}

// ---- reader ---------------------------------------------------------------------
function mountReader(host, markdown, opts = {}) {
  const model = buildModel(markdown);
  const rootPath = model.roots[0];
  const modeFor = (w) => (w >= 900 ? 'persistent' : w < 480 ? 'sheet' : 'closed');
  const nav = new Navigator(model, rootPath, {
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    outlineMode: modeFor(host.clientWidth),
  });
  const expanded = new Set(ancestors(model, rootPath));
  const R = { model, nav, host, manual: !!opts.manual, entranceTimer: null, raf: null, last: 0, liveSeq: nav.liveSeq || 0, destroyed: false, ro: null, mq: null };

  const root = h('section', { class: 'reader', 'aria-label': 'Diagram explorer' });
  const live = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', id: 'live' });
  host.replaceChildren(root, live);

  function currentControl() {
    const a = document.activeElement;
    return a && root.contains(a) ? a.dataset.control : null;
  }
  const find = (c) => root.querySelector(`[data-control="${CSS.escape(c)}"]`);

  function render() {
    if (R.destroyed) return;
    const keep = currentControl();
    const w = host.clientWidth;
    const mode = modeFor(w);
    if (mode !== nav.outlineMode) { nav.outlineMode = mode; nav.outlineOpen = mode === 'persistent'; }
    if (R.lastCurrent !== nav.current) { ancestors(model, nav.current).forEach((a) => expanded.add(a)); R.lastCurrent = nav.current; } // expand the path to the current view once per move
    const v = nav.view(), crumbs = breadcrumb(model, nav.current);
    root.className = `reader mode-${mode}`;
    root.dataset.mode = mode;
    root.dataset.view = nav.current;

    // bar
    const back = h('button', { class: 'back', type: 'button', 'data-control': 'back', hidden: !nav.canBack(), 'aria-label': nav.canBack() ? `Back to ${model.byPath.get(nav.stack.at(-1).view).title}` : 'Back', text: 'Back' });
    const crumbEls = [];
    const folded = mode === 'sheet' && crumbs.length > 2;
    if (folded) crumbEls.push(h('li', {}, h('button', { type: 'button', 'data-control': 'crumb-fold', 'aria-label': 'Show full path in the outline', text: '…' })));
    (folded ? crumbs.slice(-2) : crumbs).forEach((c, i, arr) => {
      const isCur = c.path === nav.current;
      crumbEls.push(h('li', {}, isCur ? h('span', { 'aria-current': 'location', text: c.title }) : h('button', { type: 'button', 'data-control': `crumb:${c.path}`, 'aria-label': `Go to ${c.title}`, text: c.title })));
    });
    const hasOutline = model.byPath.get(rootPath).children.length > 0;
    const toggle = h('button', { type: 'button', 'data-control': 'explore-toggle', 'aria-expanded': String(nav.outlineOpen), 'aria-controls': 'outline', hidden: !hasOutline || mode === 'persistent', text: 'Explore system' });
    const bar = h('div', { class: 'bar' }, back, h('nav', { class: 'crumbs', 'aria-label': 'Path' }, h('ol', {}, crumbEls)), toggle);

    // outline: nested lists, disclosure buttons and separate destination buttons
    const li = (n) => {
      const open = expanded.has(n.path);
      const isCur = n.path === nav.current;
      return h('li', {},
        h('div', { class: 'row' },
          n.children.length ? h('button', { class: 'disc', type: 'button', 'data-control': `disc:${n.path}`, 'aria-expanded': String(open), 'aria-label': `${open ? 'Collapse' : 'Expand'} ${n.title}`, text: open ? '▾' : '▸' }) : h('span', { class: 'spacer' }),
          h('button', { class: 'dest', type: 'button', 'data-control': `outline:${n.path}`, 'aria-current': isCur ? 'location' : false },
            n.title, h('span', { class: 'cnt', text: ` · ${n.count} parts${n.hasStory ? ', story' : ''}` }))),
        n.children.length && open ? h('ul', {}, n.children.map(li)) : null);
    };
    const outline = h('div', { class: 'outline', id: 'outline', 'data-control': 'outline-panel', hidden: !(nav.outlineOpen || mode === 'persistent'), ...(mode === 'sheet' ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Explore system' } : { role: 'region', 'aria-label': 'Explore system' }) },
      mode === 'persistent' ? null : h('button', { class: 'sheetclose', type: 'button', 'data-control': 'outline-close', text: 'Close' }),
      h('ul', {}, li(outlineTree(model, rootPath))));

    // stage
    const heading = h('h2', { id: 'heading', tabindex: '-1', 'data-control': 'heading', text: v.title });
    const sub = h('p', { class: 'sub', text: crumbs.length > 1 ? `Inside ${crumbs.slice(0, -1).map((c) => c.title).join(' › ')}` : (v.summary ?? '') });
    const canvas = h('div', { class: `canvas${nav.entering && !nav.reducedMotion ? ' entering' : ''}`, 'data-control': 'canvas' });
    const player = h('div', { class: 'player', 'data-control': 'player' });
    const plain = h('p', { class: 'plain', text: v.story ? '' : 'Static map. No timeline.' });
    const stage = h('main', { class: 'stage' }, heading, sub, canvas, player, plain);
    root.replaceChildren(bar, h('div', { class: 'body' }, outline, stage));
    root.style.setProperty('--barh', `${bar.offsetHeight}px`);
    R.canvas = canvas; R.player = player;
    renderCanvas(); renderPlayer();

    // focus: a pending request wins; otherwise keep the activated control
    const req = nav.focus;
    if (req && !nav.entering) {
      nav.focus = null;
      const el = req.kind === 'control' ? find(req.control) : null;
      (el && !el.hidden ? el : heading).focus();
    } else if (keep) { const el = find(keep); if (el && !el.hidden) el.focus(); }
    if (nav.liveSeq !== R.liveSeq && !nav.entering) {
      R.liveSeq = nav.liveSeq;
      live.textContent = '';
      later(() => { live.textContent = nav.live; reg.announcements.push(nav.live); }, 30);
    }
  }

  function renderCanvas() {
    const v = nav.view();
    const W = R.canvas.clientWidth || host.clientWidth - 24;
    const narrow = W < 440;
    const L = layout(v, W, narrow);
    R.canvas.style.height = `${L.height}px`;
    const frame = nav.frame();
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<defs><marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker></defs>';
    const pt = (id, side) => { const p = L.pos.get(id); return side === 'b' ? [p.x + p.w / 2, p.y + p.h] : side === 't' ? [p.x + p.w / 2, p.y] : side === 'r' ? [p.x + p.w, p.y + p.h / 2] : [p.x, p.y + p.h / 2]; };
    const lines = new Map();
    for (const e of v.graph.edges) {
      const a = L.pos.get(e.from), b = L.pos.get(e.to);
      let p1, p2;
      if (b.y > a.y + 1) { p1 = pt(e.from, 'b'); p2 = pt(e.to, 't'); }
      else if (b.y < a.y - 1) { p1 = pt(e.from, 't'); p2 = pt(e.to, 'b'); }
      else if (b.x > a.x) { p1 = pt(e.from, 'r'); p2 = pt(e.to, 'l'); } else { p1 = pt(e.from, 'l'); p2 = pt(e.to, 'r'); }
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', p1[0]); ln.setAttribute('y1', p1[1]); ln.setAttribute('x2', p2[0]); ln.setAttribute('y2', p2[1]);
      ln.setAttribute('class', `edge${e.op === '==>' ? ' thick' : ''}${e.op === '-.->' ? ' dashed' : ''}`);
      ln.setAttribute('marker-end', 'url(#ah)');
      svg.append(ln); lines.set(`${e.from}>${e.to}`, [p1, p2]);
    }
    R.canvas.replaceChildren(svg);
    for (const { g, x, y, w, h: hh } of L.groups) {
      const childView = v.children.map((c) => model.byPath.get(c)).find((c) => c.target.kind === 'group' && c.id === g.id);
      const box = h('div', { class: 'group', style: `left:${x}px;top:${y}px;width:${w}px;height:${hh}px`, 'data-group': g.id });
      if (childView) {
        const b = h('button', { class: 'gt opens', type: 'button', 'data-control': `node:${g.id}`, 'aria-label': `Explore ${g.title}, ${childView.locals.size} parts inside`, text: `${g.title} · ${childView.locals.size} inside` });
        listen(b, 'click', () => go(childView.path, { kind: 'diagram', control: `node:${g.id}` }));
        box.append(b);
      } else box.append(h('p', { class: 'gt', text: g.title }));
      R.canvas.append(box);
    }
    for (const n of v.graph.nodes.values()) {
      const p = L.pos.get(n.id);
      const boundary = v.boundary.has(n.id);
      const childPath = boundary ? null : opensTo(model, v.path, n.id);
      const childView = childPath && model.byPath.get(childPath);
      const status = frame?.states[n.id];
      const label = partLabel(v, n.id);
      const kids = [h('b', { text: label.length > 22 ? n.label : n.label }), v.subtitles[n.id] ? h('small', { text: v.subtitles[n.id] }) : null,
        childView ? h('span', { class: 'badge', text: `${childView.locals.size} inside` }) : null,
        status ? h('span', { class: 'st', text: ` ${status.state}${status.detail ? ` · ${status.detail}` : ''}` }) : null];
      const cls = `node${boundary ? ' boundary' : ''}${n.shape === 'store' ? ' store' : ''}${childView ? ' opens' : ''}`;
      const style = `left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px`;
      if (childView) {
        const b = h('button', { class: cls, type: 'button', style, 'data-node': n.id, 'data-control': `node:${n.id}`, 'aria-label': `Explore ${label}, ${childView.locals.size} parts inside` }, kids);
        listen(b, 'click', () => go(childView.path, { kind: 'diagram', control: `node:${n.id}` }));
        R.canvas.append(b);
      } else {
        R.canvas.append(h('div', { class: cls, style, 'data-node': n.id, ...(boundary ? { 'data-boundary': 'true', 'aria-label': `${label}, outside this diagram` } : {}) }, kids));
      }
    }
    for (const f of frame?.inFlight ?? []) {
      const l = lines.get(`${f.from}>${f.to}`);
      if (!l) continue;
      const [[x1, y1], [x2, y2]] = l;
      R.canvas.append(h('div', { class: 'dot', 'data-transfer': `${f.from}>${f.to}`, 'data-fraction': f.fraction.toFixed(2), style: `left:${x1 + (x2 - x1) * f.fraction}px;top:${y1 + (y2 - y1) * f.fraction}px` }));
    }
  }

  function renderPlayer() {
    const v = nav.view(), s = nav.vs(), el = R.player;
    if (!v.story) { el.replaceChildren(); el.hidden = true; return; }
    el.hidden = false;
    const f = nav.frame(), N = v.story.steps.length;
    const step = v.story.steps[f.stepIndex];
    const busy = !!nav.entering;
    const btn = (control, text, fn, extra = {}) => { const b = h('button', { type: 'button', 'data-control': control, disabled: busy, text, ...extra }); listen(b, 'click', () => { fn(); update(); }); return b; };
    const kids = [h('p', { class: 'cap', text: `${s.mode === 'poster' ? 'Preview · ' : ''}Step ${f.stepIndex + 1} of ${N}: ${step.caption}` })];
    if (nav.reducedMotion) {
      v.story.steps.forEach((st, i) => kids.push(btn(`step:${i}`, `Step ${i + 1}`, () => nav.selectStep(i), { 'aria-current': i === f.stepIndex && s.mode !== 'poster' ? 'step' : false })));
    } else {
      if (s.mode === 'poster') kids.push(btn('primary', 'Play from start', () => nav.play()));
      else if (s.mode === 'playing') kids.push(btn('primary', 'Pause', () => nav.pause()));
      else if (s.mode === 'paused') { kids.push(btn('primary', 'Continue', () => nav.play())); kids.push(btn('replay', 'Replay', () => { s.mode = 'done'; nav.play(); })); }
      else kids.push(btn('primary', 'Replay', () => nav.play()));
    }
    kids.push(h('span', { class: 'pos', text: `${s.mode} @ ${Math.round(s.t)} ms` }));
    const keep = currentControl();
    el.replaceChildren(...kids);
    if (keep) { const b = el.querySelector(`[data-control="${CSS.escape(keep)}"]`); if (b) b.focus(); }
  }

  // ---- actions ------------------------------------------------------------------
  function go(path, via) {
    if (R.destroyed) return;
    const isAncestor = ancestors(model, nav.current).includes(path) && path !== nav.current;
    if (isAncestor) nav.chooseAncestor(path); else nav.enter(path, via);
    if (!nav.outlineOpen) { /* closed by navigation */ }
    startEntrance();
    update();
  }
  function startEntrance() {
    if (R.entranceTimer) { cancel(R.entranceTimer); R.entranceTimer = null; }
    if (nav.entering) R.entranceTimer = later(() => { R.entranceTimer = null; nav.settle(); update(); }, ENTRANCE_MS);
  }
  function update() { render(); ticker(); }

  listen(root, 'click', (e) => {
    const c = e.target.closest('[data-control]')?.dataset.control;
    if (!c) return;
    if (c === 'back') { nav.back(); startEntrance(); update(); }
    else if (c.startsWith('crumb:')) go(c.slice(6));
    else if (c === 'crumb-fold') { nav.openOutline(); update(); focusOutline(); }
    else if (c === 'explore-toggle') { if (nav.outlineOpen) nav.dismissOutline(); else { nav.openOutline(); } update(); if (nav.outlineOpen) focusOutline(); }
    else if (c === 'outline-close') { nav.dismissOutline(); update(); }
    else if (c.startsWith('disc:')) { const p = c.slice(5); expanded.has(p) ? expanded.delete(p) : expanded.add(p); update(); }
    else if (c.startsWith('outline:')) go(c.slice(8), { kind: 'outline', control: c });
  });
  function focusOutline() { const el = root.querySelector('.outline [aria-current]') || root.querySelector('.outline button'); el?.focus(); }
  listen(root, 'keydown', (e) => {
    if (e.key === 'Escape' && nav.outlineOpen && nav.outlineMode !== 'persistent') { e.preventDefault(); nav.dismissOutline(); update(); }
    if (e.key === 'Tab' && nav.outlineOpen && nav.outlineMode === 'sheet') {
      const f = [...root.querySelectorAll('.outline button')].filter((b) => b.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });

  // ---- clock: only the visible, playing view advances; hidden tab never does ------
  function ticker() {
    if (R.destroyed || R.manual || R.raf) return;
    if (nav.vs().mode !== 'playing' || nav.hidden || nav.entering) return;
    R.last = performance.now();
    const loop = (now) => {
      reg.raf.delete(R.raf); R.raf = null;
      const dt = Math.min(100, Math.max(0, now - R.last)); R.last = now;
      if (nav.vs().mode === 'playing' && !nav.hidden) {
        const before = nav.vs().mode;
        nav.tick(dt);
        renderCanvas(); frameText();
        if (nav.vs().mode !== before) { update(); return; }
      }
      ticker();
    };
    R.raf = requestAnimationFrame(loop); reg.raf.add(R.raf);
  }
  function frameText() { const p = R.player?.querySelector('.pos'); if (p) p.textContent = `${nav.vs().mode} @ ${Math.round(nav.vs().t)} ms`; }

  function advance(ms) { // test hook: simulated clock
    const before = nav.vs().mode;
    nav.tick(ms);
    if (nav.vs().mode !== before) update(); else { renderCanvas(); renderPlayer(); }
  }

  listen(document, 'visibilitychange', () => { nav.setHidden(document.hidden); if (R.raf) { cancelAnimationFrame(R.raf); reg.raf.delete(R.raf); R.raf = null; } ticker(); });
  R.mq = matchMedia('(prefers-reduced-motion: reduce)');
  listen(R.mq, 'change', () => { nav.setReducedMotion(R.mq.matches); if (R.mq.matches && R.entranceTimer) { cancel(R.entranceTimer); R.entranceTimer = null; nav.settle(); } update(); });
  let lastW = host.clientWidth;
  R.ro = new ResizeObserver(() => { if (host.clientWidth !== lastW) { lastW = host.clientWidth; update(); } });
  R.ro.observe(host);

  R.destroy = () => {
    R.destroyed = true;
    nav.destroy();
    if (R.entranceTimer) cancel(R.entranceTimer);
    if (R.raf) { cancelAnimationFrame(R.raf); reg.raf.delete(R.raf); }
    R.ro.disconnect();
    for (const [t, ty, fn, o] of reg.listeners.splice(0)) t.removeEventListener(ty, fn, o);
    host.replaceChildren();
  };
  R.advance = advance;
  R.go = go;
  render(); ticker();
  return R;
}

// ---- test surface ---------------------------------------------------------------
const api = {
  reader: null,
  async load(doc, opts = {}) {
    const md = await (await fetch(`/doc/${encodeURIComponent(doc)}`)).text();
    api.reader?.destroy();
    api.reader = mountReader(document.getElementById('app'), md, opts);
    return api.facts();
  },
  destroy() { api.reader?.destroy(); },
  advance(ms) { api.reader.advance(ms); },
  leaks() { return { timers: reg.timers.size, raf: reg.raf.size, listeners: reg.listeners.length }; },
  errors: reg.errors,
  announcements: reg.announcements,
  setHidden(hid) {
    Object.defineProperty(document, 'hidden', { get: () => hid, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  },
  facts() {
    const R = api.reader, nav = R.nav, m = R.model;
    const root = R.host.querySelector('.reader');
    const act = document.activeElement;
    return {
      current: nav.current,
      heading: root?.querySelector('h2')?.textContent,
      crumbs: [...root.querySelectorAll('.crumbs li')].map((l) => l.textContent),
      backVisible: !root.querySelector('[data-control="back"]').hidden,
      backLabel: root.querySelector('[data-control="back"]').getAttribute('aria-label'),
      outlineOpen: !root.querySelector('.outline').hidden,
      mode: root.dataset.mode,
      outline: [...root.querySelectorAll('.outline .dest')].map((b) => ({ control: b.dataset.control, text: b.textContent, current: b.hasAttribute('aria-current') })),
      nodes: [...root.querySelectorAll('.node')].map((n) => ({ id: n.dataset.node, boundary: n.dataset.boundary === 'true', opens: n.tagName === 'BUTTON', badge: n.querySelector('.badge')?.textContent ?? null, name: n.getAttribute('aria-label') })),
      groups: [...root.querySelectorAll('.group .gt')].map((g) => ({ text: g.textContent, opens: g.tagName === 'BUTTON' })),
      player: [...root.querySelectorAll('.player button')].map((b) => b.textContent),
      playerCaption: root.querySelector('.player .cap')?.textContent ?? null,
      transfers: [...root.querySelectorAll('.dot')].map((d) => ({ id: d.dataset.transfer, fraction: d.dataset.fraction })),
      active: act?.dataset?.control ?? act?.tagName ?? null,
      activeIsHeading: act?.id === 'heading',
      live: document.getElementById('live')?.textContent,
      entering: !!nav.entering,
      nav: nav.snapshot(),
      scroll: { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth },
      model: { views: m.views.map((v) => ({ path: v.path, title: v.title, count: v.locals.size })) },
    };
  },
};
window.__relay = api;
const q = new URLSearchParams(location.search);
if (q.get('doc')) api.load(q.get('doc'), { manual: q.get('manual') === '1' });
