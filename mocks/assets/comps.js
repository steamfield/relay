// Hand-composed frames for the visual-language round. Positions are set by hand per diagram;
// a skin decides component anatomy, type, surfaces and line work. This is not the mock renderer
// and has no layout rules: it exists to find a visual identity before any renderer is built.
(function () {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const r1 = (n) => Math.round(n * 10) / 10;

  // ---------- diagrams: nodes on a hand-set grid (c = column, r = row) ----------
  const D = {};
  D.platform = {
    bands: 1, title: 'Shop platform',
    cols: 8.2, rows: 7,
    nodes: [
      { id: 'web', t: 'Web app', k: 'client', c: 2.35, r: 0 }, { id: 'mobile', t: 'Mobile app', k: 'client', c: 3.45, r: 0 },
      { id: 'cdn', t: 'CDN', k: 'edge', s: 'Fastly', c: 2.9, r: 1 },
      { id: 'gw', t: 'API gateway', k: 'edge', s: 'Envoy · 4 routes', c: 2.9, r: 2 },
      { id: 'auth', t: 'Auth', k: 'service', s: 'Go', c: 0.55, r: 3 }, { id: 'orders', t: 'Orders', k: 'service', s: 'Kotlin', c: 2.5, r: 3, inside: 6, open: 'orders', w: 124, h: 64 },
      { id: 'catalog', t: 'Catalog', k: 'service', s: 'Go', c: 4.7, r: 3 }, { id: 'search', t: 'Search', k: 'service', s: 'Rust', c: 6.2, r: 3 },
      { id: 'users', t: 'Users', k: 'store', s: 'Postgres', c: 0, r: 4 }, { id: 'sessions', t: 'Sessions', k: 'store', s: 'Redis', c: 1.05, r: 4 },
      { id: 'ordersdb', t: 'Orders', k: 'store', s: 'Postgres', c: 2.1, r: 4 }, { id: 'queue', t: 'order.events', k: 'queue', code: 1, s: 'Kafka', c: 3.15, r: 4 },
      { id: 'catdb', t: 'Catalog', k: 'store', s: 'Postgres', c: 4.35, r: 4 }, { id: 'cache', t: 'Cache', k: 'store', s: 'Redis', c: 5.4, r: 4 },
      { id: 'idx', t: 'Search index', k: 'store', s: 'OpenSearch', c: 6.45, r: 4 }, { id: 'pay', t: 'Payments', k: 'external', s: 'Stripe', c: 7.55, r: 4 },
      { id: 'reports', t: 'Reporting', k: 'service', s: 'dbt', c: 0, r: 5.1, lb: 1 }, { id: 'replica', t: 'Orders replica', k: 'store', s: 'Postgres', c: 1.3, r: 5.1 },
      { id: 'fulfil', t: 'Fulfilment', k: 'worker', c: 2.5, r: 5.1 }, { id: 'notify', t: 'Notifier', k: 'worker', c: 3.6, r: 5.1 },
      { id: 'indexer', t: 'Indexer', k: 'worker', c: 5.9, r: 5.1 },
      { id: 'wms', t: 'Warehouse', k: 'external', s: 'WMS API', c: 2.5, r: 6.2 }, { id: 'mail', t: 'Mail', k: 'external', s: 'Postmark', c: 3.6, r: 6.2 },
    ],
    groups: [{ t: 'Services', ids: ['auth', 'orders', 'catalog', 'search'] }, { t: 'Background work', ids: ['fulfil', 'notify', 'indexer'] }],
    edges: [
      ['web', 'cdn', { main: 1 }], ['mobile', 'cdn', { main: 1 }], ['cdn', 'gw', { main: 1 }],
      ['gw', 'auth'], ['gw', 'orders', { main: 1 }], ['gw', 'catalog'], ['gw', 'search'],
      ['auth', 'users'], ['auth', 'sessions'], ['orders', 'ordersdb', { main: 1 }], ['orders', 'queue', { main: 1 }], ['orders', 'pay'],
      ['catalog', 'catdb'], ['catalog', 'cache'], ['search', 'cache'], ['search', 'idx'],
      ['queue', 'fulfil', { dot: 1 }], ['queue', 'notify', { dot: 1 }], ['queue', 'indexer', { dot: 1 }],
      ['notify', 'queue', { dot: 1, label: 'retry' }], ['indexer', 'idx'], ['fulfil', 'wms'], ['notify', 'mail'],
      ['ordersdb', 'replica', { dot: 1, label: 'replication' }], ['reports', 'replica', { side: 1 }],
    ],
  };

  // Inside the Orders service: what a reader sees after opening that part of the platform map. Neighbours from the level above stay as ghosts at the edge.
  D.orders = {
    nolegend: 1, w: 840, title: 'Inside Orders', cols: 6.4, rows: 5,
    nodes: [
      { id: 'gw', t: 'API gateway', k: 'ghost', c: 2.2, r: 0 },
      { id: 'http', t: 'HTTP handler', k: 'service', s: 'POST /orders', c: 2.2, r: 1 },
      { id: 'valid', t: 'Validator', k: 'service', s: 'stock, address', c: 0.9, r: 2 }, { id: 'price', t: 'Pricing', k: 'service', s: 'tax, discounts', c: 2.2, r: 2 }, { id: 'payc', t: 'Payment client', k: 'service', s: 'retries ×3', c: 3.7, r: 2, inside: 4, open: 'payclient', w: 152, h: 64 },
      { id: 'writer', t: 'Order writer', k: 'service', s: 'one transaction', c: 2.2, r: 3 }, { id: 'outbox', t: 'Outbox relay', k: 'worker', s: 'polls every 2 s', c: 3.7, r: 3 },
      { id: 'pay', t: 'Payments', k: 'ghost', s: 'Stripe', c: 5.2, r: 2 },
      { id: 'db', t: 'Orders', k: 'ghost', s: 'store', w: 116, c: 2.2, r: 4.1 }, { id: 'q', t: 'order.events', k: 'ghost', s: 'queue', code: 1, w: 116, c: 3.7, r: 4.1 },
    ],
    groups: [{ t: 'Orders', ids: ['http', 'valid', 'price', 'payc', 'writer', 'outbox'], frame: 1 }],
    edges: [['gw', 'http', { main: 1 }], ['http', 'valid'], ['http', 'price', { main: 1 }], ['http', 'payc'], ['price', 'writer', { main: 1 }], ['valid', 'writer'], ['payc', 'pay', { side: 1 }], ['writer', 'db', { main: 1 }], ['writer', 'outbox', { side: 1, dot: 1 }], ['outbox', 'q', { dot: 1 }]],
  };
  // Inside the Payment client: a third level.
  D.payclient = {
    nolegend: 1, w: 680, title: 'Inside Payment client', cols: 5.4, rows: 4.1,
    nodes: [
      { id: 'http', t: 'HTTP handler', k: 'ghost', s: 'in Orders', c: 1.6, r: 0, w: 130 },
      { id: 'req', t: 'Request builder', k: 'service', s: 'amount, currency', c: 1.6, r: 1 },
      { id: 'keys', t: 'Idempotency keys', k: 'store', s: 'Redis · 24 h', c: 0.1, r: 2, w: 150 },
      { id: 'retry', t: 'Retry policy', k: 'service', s: '3 tries, backoff', c: 1.6, r: 2 },
      { id: 'brk', t: 'Circuit breaker', k: 'service', s: 'opens after 5 failures', c: 1.6, r: 3.1 },
      { id: 'pay', t: 'Payments', k: 'ghost', s: 'Stripe', c: 3.9, r: 3.1 },
    ],
    groups: [{ t: 'Payment client', ids: ['req', 'keys', 'retry', 'brk'], frame: 1 }],
    edges: [['http', 'req', { main: 1 }], ['req', 'retry', { main: 1 }], ['req', 'keys'], ['retry', 'brk', { main: 1 }], ['brk', 'pay', { side: 1, main: 1 }]],
  };

  // Phone compositions of the two interiors: two columns, the main path down one side, outside parts at the top and bottom.
  D.ordersPhone = {
    nolegend: 1, w: 360, title: 'Inside Orders, phone', cols: 2, rows: 6.2,
    nodes: [
      { id: 'gw', t: 'API gateway', k: 'ghost', c: 0, r: 0, w: 140, h: 38 }, { id: 'pay', t: 'Payments', k: 'ghost', s: 'Stripe', c: 1.27, r: 0, w: 140 },
      { id: 'http', t: 'HTTP handler', k: 'service', s: 'POST /orders', c: 0.635, r: 1, w: 150 },
      { id: 'price', t: 'Pricing', k: 'service', s: 'tax, discounts', c: 0, r: 2, w: 140 }, { id: 'payc', t: 'Payment client', k: 'service', s: 'retries ×3', c: 1.27, r: 2, w: 140, h: 64, inside: 4, open: 'payclient' },
      { id: 'writer', t: 'Order writer', k: 'service', s: 'one transaction', c: 0, r: 3, w: 140 }, { id: 'valid', t: 'Validator', k: 'service', s: 'stock, address', c: 1.27, r: 3, w: 140 },
      { id: 'outbox', t: 'Outbox relay', k: 'worker', s: 'polls every 2 s', c: 1.27, r: 4, w: 140 },
      { id: 'db', t: 'Orders', k: 'ghost', s: 'store', c: 0, r: 5.05, w: 140 }, { id: 'q', t: 'order.events', k: 'ghost', s: 'queue', code: 1, c: 1.27, r: 5.05, w: 140 },
    ],
    groups: [{ t: 'Orders', ids: ['http', 'price', 'payc', 'writer', 'valid', 'outbox'], frame: 1 }],
    edges: [['gw', 'http', { main: 1, txo: -40 }], ['http', 'price', { main: 1, sxo: -40 }], ['http', 'payc', { sxo: 40, txo: -30 }], ['http', 'valid', { sxo: 0, lane: 12, txo: -40 }], ['payc', 'pay', { sxo: 30 }],
      ['price', 'writer', { main: 1 }], ['valid', 'writer', { side: 1 }], ['writer', 'db', { main: 1, sxo: -30, txo: -30 }], ['writer', 'outbox', { dot: 1, sxo: 30, txo: -30 }], ['outbox', 'q', { dot: 1 }]],
  };
  D.payclientPhone = {
    nolegend: 1, w: 360, title: 'Inside Payment client, phone', cols: 2, rows: 5.0,
    nodes: [
      { id: 'http', t: 'HTTP handler', k: 'ghost', s: 'in Orders', c: 1.27, r: 0, w: 140 },
      { id: 'req', t: 'Request builder', k: 'service', s: 'amount, currency', c: 1.27, r: 1, w: 140 },
      { id: 'keys', t: 'Idempotency keys', k: 'store', s: 'Redis · 24 h', c: 0, r: 2, w: 146 }, { id: 'retry', t: 'Retry policy', k: 'service', s: '3 tries, backoff', c: 1.27, r: 2, w: 140 },
      { id: 'brk', t: 'Circuit breaker', k: 'service', s: 'opens after 5 fails', c: 1.27, r: 3, w: 140 },
      { id: 'pay', t: 'Payments', k: 'ghost', s: 'Stripe', c: 1.27, r: 4.1, w: 140 },
    ],
    groups: [{ t: 'Payment client', ids: ['req', 'keys', 'retry', 'brk'], frame: 1 }],
    edges: [['http', 'req', { main: 1 }], ['req', 'retry', { main: 1, sxo: 20, txo: 20 }], ['req', 'keys', { sxo: -30 }], ['retry', 'brk', { main: 1 }], ['brk', 'pay', { main: 1 }]],
  };

  // Foreman, step "held": one delegate's question is held while two keep working.
  D.foreman = {
    nolegend: 1, lr: 1, w: 904, title: 'Foreman holds one question', cols: 6.6, rows: 3.6,
    nodes: [
      { id: 'cc', t: 'Claude Code', k: 'service', s: 'orchestrator', c: 0, r: 1.25, w: 170, h: 100, state: 'running', detail: 'Supervising 3 runs' },
      { id: 'fm', t: 'foreman', k: 'board', s: 'daemon / dispatch board', c: 2.35, r: 1.25, w: 268, h: 262, rows: [['site-console', 'gpt-astra · turn 1', 'running'], ['site-commands', 'gpt-sol · turn 1', 'waiting'], ['site-e2e', 'gpt-terra · turn 1', 'running']], foot: 'Holding q1 from site-commands' },
      { id: 'w1', t: 'site-console', k: 'worker', s: 'gpt-astra', c: 5.3, r: 0.1, w: 230, h: 100, state: 'running', detail: 'Build console · 18 commands' },
      { id: 'w2', t: 'site-commands', k: 'worker', s: 'gpt-sol', c: 5.3, r: 1.25, w: 230, h: 100, state: 'waiting', detail: 'Asked q1 · needs an answer' },
      { id: 'w3', t: 'site-e2e', k: 'worker', s: 'gpt-terra', c: 5.3, r: 2.4, w: 230, h: 100, state: 'running', detail: 'Browser tests · 9 commands' },
    ],
    groups: [],
    edges: [['cc', 'fm', { side: 1, main: 1 }], ['fm', 'w1', { side: 1, sy: -54 }], ['w2', 'fm', { side: 1, wait: 1, label: 'Ask q1', ty: 4, sy: 4 }], ['fm', 'w3', { side: 1, sy: 62 }]],
  };
  // rr, step "busy": Agent 3 finds m4-mini locked.
  D.rr = {
    nolegend: 1, w: 790, title: 'Agent 3 finds m4-mini taken', cols: 5.6, rows: 3.9,
    nodes: [
      { id: 'a1', t: 'Agent 1', k: 'worker', s: 'rr test', c: 0.3, r: 0.35, w: 200, h: 96, state: 'done', detail: '3 passed' },
      { id: 'a2', t: 'Agent 2', k: 'worker', s: 'pytest auth', c: 0.3, r: 1.5, w: 200, h: 96, state: 'running', detail: 'Holds m4-mini' },
      { id: 'a3', t: 'Agent 3', k: 'worker', s: 'bun test lib', c: 0.3, r: 2.65, w: 200, h: 96, state: 'waiting', detail: 'Locked out of m4-mini' },
      { id: 'h1', t: 'm4-mini', k: 'host', s: 'macOS · 10 cores', c: 4.2, r: 0.8, w: 250, h: 128, state: 'running', detail: 'pytest auth', lock: 'Agent 2' },
      { id: 'h2', t: 'm1-linux', k: 'host', s: 'Linux · 8 cores', c: 4.2, r: 2.2, w: 250, h: 128, state: 'idle', detail: 'No work', lock: null },
    ],
    groups: [{ t: 'Your laptop', ids: ['a1', 'a2', 'a3'] }, { t: 'Hosts on your network', ids: ['h1', 'h2'] }],
    edges: [['a2', 'h1', { side: 1, held: 1, label: 'holds the lock', ty: -8, bend: -30 }], ['a3', 'h1', { side: 1, blocked: 1, label: 'Blocked: locked', sy: -18, ty: 26, bend: 20 }], ['a3', 'h2', { side: 1, label: 'Takes the lock', go: 1, sy: 16, ty: 16, bend: 70 }], ['a1', 'h1', { side: 1, ty: -40, bend: -70, faint: 1, label: 'released' }]],
  };

  // Foreman on a phone: only the parts the held question touches, stacked.
  D.foremanPhone = {
    nolegend: 1, w: 360, title: 'Foreman holds one question, phone', cols: 1, rows: 5.75,
    nodes: [
      { id: 'cc', t: 'Claude Code', k: 'service', s: 'orchestrator', c: 0.677, r: 0.2, w: 288, h: 100, state: 'running', detail: 'Supervising 3 runs' },
      { id: 'fm', t: 'foreman', k: 'board', s: 'dispatch board', c: 0.677, r: 2.3, w: 288, h: 262, rows: [['site-console', 'gpt-astra · turn 1', 'running'], ['site-commands', 'gpt-sol · turn 1', 'waiting'], ['site-e2e', 'gpt-terra · turn 1', 'running']], foot: 'Holding q1 from site-commands' },
      { id: 'w2', t: 'site-commands', k: 'worker', s: 'gpt-sol', c: 0.677, r: 4.45, w: 288, h: 100, state: 'waiting', detail: 'Asked q1 · needs an answer' },
    ],
    groups: [], edges: [['cc', 'fm', { main: 1 }], ['w2', 'fm', { wait: 1, label: 'Ask q1' }]],
  };

  // ---------- geometry shared by skins ----------
  function place(d, G) {
    const N = {};
    d.nodes.forEach((n) => { const sz = n.w && !G.flat ? [n.w, n.h || G.size(n)[1]] : G.size(n); N[n.id] = Object.assign({}, n, { w: sz[0], h: sz[1], x: G.mx + n.c * G.cw + (G.nw - sz[0]) / 2, y: G.my + n.r * G.rh + (G.nh - sz[1]) / 2 }); });
    return N;
  }
  // Orthogonal routes: out of the bottom, along a channel between rows, into the top. Ports are spread so no two links share a point.
  function route(d, N, G) {
    const E = d.edges.map(([a, b, o]) => ({ a: N[a], b: N[b], o: o || {} }));
    const dirOf = (e) => (e.o.side ? 'side' : e.b.r > e.a.r + 0.2 ? 'down' : e.b.r < e.a.r - 0.2 ? 'up' : 'side');
    E.forEach((e) => (e.dir = dirOf(e)));
    const cx = (n) => n.x + n.w / 2;
    const spread = (list, key, n, sign) => { list.sort((p, q) => cx(p[key]) - cx(q[key])); list.forEach((e, i) => { const off = (i - (list.length - 1) / 2) * G.port; e[sign] = cx(n) + off; }); };
    Object.values(N).forEach((n) => {
      spread(E.filter((e) => (e.a === n && e.dir === 'down') || (e.b === n && e.dir === 'up')), 'b', n, 'tmp');
      E.filter((e) => e.a === n && e.dir === 'down').forEach((e) => (e.sx = e.tmp));
      E.filter((e) => e.b === n && e.dir === 'up').forEach((e) => (e.tx = e.tmp));
      const top = E.filter((e) => (e.b === n && e.dir === 'down') || (e.a === n && e.dir === 'up'));
      top.sort((p, q) => cx(p.dir === 'down' ? p.a : p.b) - cx(q.dir === 'down' ? q.a : q.b));
      top.forEach((e, i) => { const x = cx(n) + (i - (top.length - 1) / 2) * G.port; if (e.dir === 'down') e.tx = x; else e.sx = x; });
    });
    E.forEach((e) => { if (e.o.sxo != null) e.sx = cx(e.a) + e.o.sxo; if (e.o.txo != null) e.tx = cx(e.b) + e.o.txo; });
    // lanes per gap, longest horizontal run nearest the source row
    const gaps = {};
    E.filter((e) => e.dir === 'down' || e.dir === 'up').forEach((e) => { const k = Math.min(e.a.r, e.b.r) + '>' + Math.max(e.a.r, e.b.r); (gaps[k] = gaps[k] || []).push(e); });
    Object.values(gaps).forEach((list) => {
      const bent = list.filter((e) => Math.abs(e.sx - e.tx) > 1).sort((p, q) => Math.abs(q.sx - q.tx) - Math.abs(p.sx - p.tx));
      const up = list[0].dir === 'up' ? list[0].b : list[0].a, lo = list[0].dir === 'up' ? list[0].a : list[0].b;
      const y0 = Math.max(...list.map((e) => (e.dir === 'up' ? e.b : e.a)).map((n) => n.y + n.h)), y1 = Math.min(...list.map((e) => (e.dir === 'up' ? e.a : e.b)).map((n) => n.y));
      bent.forEach((e, i) => (e.cy = y0 + (y1 - y0) * (i + 1) / (bent.length + 1)));
      list.forEach((e) => { if (e.o.lane != null) e.cy = (e.dir === 'up' ? e.a.y : e.b.y) - e.o.lane; });
    });
    E.forEach((e) => {
      if (e.dir === 'down') e.pts = Math.abs(e.sx - e.tx) <= 1 ? [[e.sx, e.a.y + e.a.h], [e.tx, e.b.y]] : [[e.sx, e.a.y + e.a.h], [e.sx, e.cy], [e.tx, e.cy], [e.tx, e.b.y]];
      else if (e.dir === 'up') e.pts = Math.abs(e.sx - e.tx) <= 1 ? [[e.sx, e.a.y], [e.tx, e.b.y + e.b.h]] : [[e.sx, e.a.y], [e.sx, e.cy], [e.tx, e.cy], [e.tx, e.b.y + e.b.h]];
      else { const l2r = e.b.x > e.a.x, ay = e.a.y + e.a.h / 2 + (G.flat ? 0 : e.o.sy || 0), by = e.b.y + e.b.h / 2 + (G.flat ? 0 : e.o.ty || 0), sx = l2r ? e.a.x + e.a.w : e.a.x, tx = l2r ? e.b.x : e.b.x + e.b.w;
        e.pts = Math.abs(ay - by) < 1 ? [[sx, ay], [tx, by]] : [[sx, ay], [(sx + tx) / 2 + (e.o.bend || 0), ay], [(sx + tx) / 2 + (e.o.bend || 0), by], [tx, by]]; }
    });
    return E;
  }
  const pathD = (pts, rad) => {
    let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], q = pts[i + 1], o = pts[i - 1];
      if (!q) { d += `L${r1(p[0])} ${r1(p[1])}`; break; }
      const l1 = Math.hypot(p[0] - o[0], p[1] - o[1]), l2 = Math.hypot(q[0] - p[0], q[1] - p[1]), r = Math.min(rad, l1 / 2, l2 / 2);
      const a = [p[0] - (p[0] - o[0]) / l1 * r, p[1] - (p[1] - o[1]) / l1 * r], b = [p[0] + (q[0] - p[0]) / l2 * r, p[1] + (q[1] - p[1]) / l2 * r];
      d += `L${r1(a[0])} ${r1(a[1])}Q${r1(p[0])} ${r1(p[1])} ${r1(b[0])} ${r1(b[1])}`;
    }
    return d;
  };
  const arrow = (pts, size) => { const q = pts[pts.length - 1], p = pts[pts.length - 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
    return `M${r1(q[0])} ${r1(q[1])}L${r1(q[0] - ux * size - uy * size * 0.5)} ${r1(q[1] - uy * size + ux * size * 0.5)}L${r1(q[0] - ux * size + uy * size * 0.5)} ${r1(q[1] - uy * size - ux * size * 0.5)}Z`; };
  const mid = (pts) => { let best = 0, m = pts[0]; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l > best) { best = l; m = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2]; } } return m; };

  // ---------- skins ----------
  const SKINS = {};

  // 1. Switchboard. Solid plates whose surface says what a part is: black plates route traffic, white plates do work,
  // drums keep data, hatched plates belong to someone else. Dense, high contrast, technical type.
  SKINS.switchboard = {
    name: 'Switchboard',
    G: { mx: 36, my: 30, cw: 124, rh: 104, nw: 120, nh: 56, port: 14,
      size: (n) => (n.k === 'client' ? [104, 34] : n.k === 'store' ? [120, 58] : n.k === 'edge' ? [150, 50] : [Math.max(116, n.t.length * 8.4 + 26), n.s || n.k === 'queue' ? 50 : 38]) },
    css: `
      .cs { font-family: "Seravek", "Atkinson Hyperlegible Next", "Gill Sans Nova", "Segoe UI", system-ui, sans-serif; }
      .cs .bg { fill: #FFFFFF; } .cs .grp { fill: none; stroke: #9AA39D; stroke-width: 1; } .cs .grp-t { font-size: 12.5px; font-weight: 600; fill: #2A3330; paint-order: stroke; stroke: #fff; stroke-width: 8px; }
      .cs .e { fill: none; stroke: #2A3330; stroke-width: 1.25; } .cs .e.main { stroke-width: 3; stroke: #121816; } .cs .e.dot { stroke-dasharray: 1.5 4; stroke-linecap: round; stroke-width: 1.75; }
      .cs .pd { fill: #121816; }
      .cs .lbl { font-size: 12px; font-weight: 500; fill: #2A3330; paint-order: stroke; stroke: #fff; stroke-width: 6px; stroke-linejoin: round; }
      .cs .nm { font-size: 15px; font-weight: 600; fill: #121816; } .cs .sb { font-size: 12px; fill: #5A6560; } .cs .code { font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
      .cs .plate { fill: #FFFFFF; stroke: #121816; stroke-width: 1.5; }
      .cs .k-edge .plate { fill: #121816; } .cs .k-edge .nm { fill: #FFFFFF; } .cs .k-edge .sb { fill: #B9C2BD; }
      .cs .k-worker .plate { stroke-width: 1; } .cs .k-client .plate { stroke-width: 1; }
      .cs .k-external .plate { fill: url(#cs-hatch); stroke-width: 1; }
      .cs .cap { fill: #D5D9D3; stroke: #121816; stroke-width: 1.5; } .cs .cell { fill: none; stroke: #121816; stroke-width: 1; } .cs .cell.on { fill: #121816; }
      .cs .legend text { font-size: 12.5px; fill: #2A3330; } .cs .legend .sw { stroke: #121816; stroke-width: 1; }
      .cs .st { font-size: 13px; font-weight: 700; } .cs .dt { font-size: 12.5px; fill: #2A3330; }
      .cs .s-running .st { fill: #1D4FB3; } .cs .s-running .lamp { fill: #1D4FB3; } .cs .s-done .st { fill: #12694F; } .cs .s-done .lamp { fill: #12694F; }
      .cs .s-idle .st { fill: #5A6560; } .cs .s-idle .lamp { fill: none; stroke: #5A6560; stroke-width: 1.5; }
      .cs .s-waiting > .plate { fill: #F4B740; } .cs .s-waiting .st { fill: #121816; } .cs .s-waiting .lamp { fill: #121816; } .cs .s-waiting .sb, .cs .s-waiting .dt { fill: #3A2A05; }
      .cs .k-board .plate { fill: #121816; } .cs .k-board .nm { fill: #fff; font-size: 19px; } .cs .k-board .sb { fill: #A9B4AE; }
      .cs .row { fill: #1E2A33; } .cs .row.w { fill: #F4B740; } .cs .rn { font: 600 13px ui-monospace, Menlo, monospace; fill: #fff; } .cs .rs { font-size: 12px; fill: #9FB0C0; }
      .cs .rw { font-size: 12px; font-weight: 700; fill: #8FB4FF; } .cs .row.w ~ .x { fill: #121816; } .cs .wrow .rn, .cs .wrow .rw { fill: #121816; } .cs .wrow .rs { fill: #3A2A05; }
      .cs .foot { fill: #F4B740; } .cs .foot-t { font-size: 13px; font-weight: 600; fill: #121816; }
      .cs .k-ghost .plate { fill: none; stroke: #7C8782; stroke-width: 1; stroke-dasharray: 3 3; } .cs .k-ghost .nm { fill: #4A544F; font-size: 15px; } .cs .k-host .plate { stroke-width: 2; } .cs .k-host .nm { font: 700 16px ui-monospace, Menlo, monospace; } .cs .k-worker.s-running .nm, .cs .k-worker.s-waiting .nm, .cs .k-worker.s-done .nm { font: 600 14px ui-monospace, Menlo, monospace; }
      .cs .lock { fill: #121816; } .cs .lockbar { fill: #121816; } .cs .lock-t { font-size: 12px; font-weight: 700; fill: #fff; } .cs .free-t { font-size: 12px; font-weight: 600; fill: #5A6560; }
      .cs .stack { fill: #fff; stroke: #121816; stroke-width: 1.5; } .cs .open-t { font-size: 12px; font-weight: 600; fill: #1D4FB3; }
      .cs .frame { fill: none; stroke: #121816; stroke-width: 2; } .cs .frame-tab { fill: #121816; } .cs .frame-t { font-size: 13px; font-weight: 700; fill: #fff; }
      .cs .e.wait { stroke: #B26A00; stroke-width: 2.5; } .cs .e.blocked { stroke: #B26A00; stroke-width: 2; stroke-dasharray: 6 4; } .cs .e.held { stroke-width: 3.5; } .cs .e.go { stroke: #1D4FB3; stroke-width: 2.5; } .cs .e.faint { stroke: #9AA39D; }
      .cs .lbl.amber { fill: #7A4700; }
    `,
    defs: `<pattern id="cs-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><rect width="1" height="6" fill="#C6CCC5"/></pattern>`,
    node(n) {
      const { w, h } = n; let s = `<g class="n k-${n.k}" transform="translate(${r1(n.x)} ${r1(n.y)})">`;
      if (n.k === 'client') return s + `<rect class="plate" width="${w}" height="${h}" rx="2"/><text class="nm" x="${w / 2}" y="${h / 2 + 5}" text-anchor="middle">${esc(n.t)}</text></g>`;
      if (n.k === 'store') s += `<path class="plate" d="M0 9V${h - 9}A${w / 2} 9 0 0 0 ${w} ${h - 9}V9"/><ellipse class="cap" cx="${w / 2}" cy="9" rx="${w / 2}" ry="9"/>`;
      else s += `<rect class="plate" width="${w}" height="${h}" rx="2"/>`;
      const ty = n.k === 'store' ? 36 : n.k === 'board' ? 34 : 22;
      if (n.inside) s = s.replace(`class="n k-${n.k}"`, `class="n k-${n.k}" data-open="${n.open}" style="cursor:pointer"`).replace('<rect class="plate"', `<rect class="stack" x="5" y="5" width="${w}" height="${h}" rx="2"/><rect class="plate"`) + `<text class="open-t" x="12" y="${h - 9}">${n.inside} parts inside</text>`;
      if (n.k === 'board') s += `<text class="nm" x="18" y="${ty}">${esc(n.t)}</text><text class="sb" x="${26 + n.t.length * 10.5}" y="${ty - 1}">${esc(n.s)}</text>`;
      else s += `<text class="nm${n.code ? ' code' : ''}" x="12" y="${ty}">${esc(n.t)}</text>` + (n.s ? `<text class="sb" x="12" y="${ty + 15}">${esc(n.s)}</text>` : '');
      if (n.rows) { n.rows.forEach((r, i) => { const y = 52 + i * 58, wt = r[2] === 'waiting'; s += `<g class="${wt ? 'wrow' : ''}"><rect class="row${wt ? ' w' : ''}" x="10" y="${y}" width="${w - 20}" height="50" rx="2"/><text class="rn" x="22" y="${y + 22}">${esc(r[0])}</text><text class="rs" x="22" y="${y + 39}">${esc(r[1])}</text><text class="rw" x="${w - 22}" y="${y + 23}" text-anchor="end">${r[2] === 'waiting' ? 'Waiting' : 'Running'}</text></g>`; });
        s += `<rect class="foot" x="10" y="${h - 36}" width="${w - 20}" height="26" rx="2"/><text class="foot-t" x="20" y="${h - 19}">${esc(n.foot)}</text>`; }
      if (n.state) { const W = { running: 'Running', waiting: 'Waiting', done: 'Done', idle: 'Idle' }[n.state], y = ty + 34;
        s = s.replace(`class="n k-${n.k}"`, `class="n k-${n.k} s-${n.state}"`) + (n.state === 'waiting' ? `<path class="lamp" d="M12 ${y - 9}h3.5v10h-3.5zM18.5 ${y - 9}h3.5v10h-3.5z"/>` : n.state === 'done' ? `<path d="M12 ${y - 4}l4 4l7-9" fill="none" stroke="#12694F" stroke-width="2.25"/>` : `<circle class="lamp" cx="17" cy="${y - 4}" r="5"/>`) + `<text class="st" x="30" y="${y}">${W}</text><text class="dt" x="30" y="${y + 16}">${esc(n.detail || '')}</text>`; }
      if (n.lock !== undefined) s += n.lock ? `<rect class="lockbar" x="10" y="${h - 32}" width="${w - 20}" height="22" rx="3"/><path d="M19 ${h - 22}v-3a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="#fff" stroke-width="1.75"/><rect x="17" y="${h - 22}" width="11" height="8" rx="1.5" fill="#fff"/><text class="lock-t" x="36" y="${h - 16}">Locked · held by ${esc(n.lock)}</text>` : `<text class="free-t" x="12" y="${h - 16}">Unlocked · free to take</text>`;
      if (n.k === 'queue') s += [0, 1, 2].map((i) => `<rect class="cell${i === 0 ? ' on' : ''}" x="${w - 40 + i * 10}" y="${h - 17}" width="8" height="8"/>`).join('');
      return s + '</g>';
    },
    legend: [['plate k-edge', 'routes traffic'], ['plate', 'does work'], ['cap', 'keeps data'], ['hatch', 'someone else’s']],
  };


  // 2. Atlas. A map, not a set of boxes: every part is a small solid symbol with its name beside it, and lines carry the colour of the
  // service that owns them, so "whose is this?" is answered by colour and position. Reads at a glance and holds many parts in little space.
  const DOMAIN = { auth: 'a', users: 'a', sessions: 'a', orders: 'o', ordersdb: 'o', queue: 'o', pay: 'o', replica: 'o', reports: 'o', fulfil: 'o', notify: 'o', wms: 'o', mail: 'o', catalog: 'c', catdb: 'c', cache: 'c', search: 's', idx: 's', indexer: 's' };
  const HUE = { a: '#7A4FB0', o: '#C2471B', c: '#16795F', s: '#1F5FBF', x: '#1B2320' };
  SKINS.atlas = {
    name: 'Atlas', groups: false,
    G: { flat: true, mx: 44, my: 34, cw: 124, rh: 100, nw: 24, nh: 24, port: 7, size: () => [24, 24] },
    css: `
      .cs { font-family: "Avenir Next", "Segoe UI", system-ui, sans-serif; }
      .cs .bg { fill: #FBFAF6; } .cs .e { fill: none; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; } .cs .e.main { stroke-width: 6; } .cs .e.dot { stroke-dasharray: 0.1 7; stroke-width: 3.5; }
      .cs .nm { font-size: 13.5px; font-weight: 600; fill: #1B2320; paint-order: stroke; stroke: #FBFAF6; stroke-width: 5px; stroke-linejoin: round; }
      .cs .sb { font-size: 10.5px; fill: #5F6B66; paint-order: stroke; stroke: #FBFAF6; stroke-width: 4px; stroke-linejoin: round; }
      .cs .lbl { font-size: 10.5px; font-weight: 600; fill: #1B2320; paint-order: stroke; stroke: #FBFAF6; stroke-width: 5px; stroke-linejoin: round; }
      .cs .sym { stroke: #FBFAF6; stroke-width: 2.5; } .cs .hole { fill: #FBFAF6; }
      .cs .legend text { font-size: 11px; fill: #4A544F; } .cs .lbl.amber { fill: #7A4700; }
      .cs .stw { font-size: 12px; font-weight: 700; paint-order: stroke; stroke: #FBFAF6; stroke-width: 4px; } .cs .code { font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; }
    `,
    edge(e) { const c = e.o.wait ? '#B26A00' : HUE[DOMAIN[e.b.id] || DOMAIN[e.a.id] || 'x']; return `<path class="e${e.o.main ? ' main' : ''}${e.o.dot ? ' dot' : ''}" stroke="${c}" d="${pathD(e.pts, 14)}"/><path fill="${c}" stroke="#FBFAF6" stroke-width="1" d="${arrow(e.pts.slice(0, -1).concat([[e.pts[e.pts.length - 1][0], e.pts[e.pts.length - 1][1] - (e.dir === 'down' ? 3 : e.dir === 'up' ? -3 : 0)]]), 9)}"/>`; },
    node(n) {
      const c = HUE[DOMAIN[n.id] || 'x']; let g = `<g transform="translate(${r1(n.x)} ${r1(n.y)})">`;
      if (n.k === 'store') g += `<path class="sym" fill="${c}" d="M1 6V18A11 5 0 0 0 23 18V6A11 5 0 0 0 1 6Z"/><path d="M1 6A11 5 0 0 0 23 6" fill="none" stroke="#FBFAF6" stroke-width="1.5"/>`;
      else if (n.k === 'queue') g += `<rect class="sym" fill="${c}" x="0" y="5" width="24" height="14" rx="2"/><path d="M8 5V19M16 5V19" stroke="#FBFAF6" stroke-width="1.5"/>`;
      else if (n.k === 'external') g += `<rect class="sym" fill="#FBFAF6" stroke="${c}" x="2" y="2" width="20" height="20" rx="2" style="stroke:${c};stroke-width:2.5"/><path d="M7 17L17 7M11 7H17V13" fill="none" stroke="${c}" stroke-width="2"/>`;
      else if (n.k === 'edge') g += `<rect class="sym" fill="${c}" x="1" y="1" width="22" height="22" rx="3"/><path d="M6 12H18M13 7L18 12L13 17" fill="none" stroke="#FBFAF6" stroke-width="2"/>`;
      else if (n.k === 'client') g += `<circle class="sym" fill="${c}" cx="12" cy="12" r="11"/><circle class="hole" cx="12" cy="12" r="5.5"/>`;
      else if (n.k === 'worker') g += `<circle class="sym" fill="#FBFAF6" cx="12" cy="12" r="9.5" style="stroke:${c};stroke-width:3"/>`;
      else g += `<circle class="sym" fill="${c}" cx="12" cy="12" r="11"/>`;
      if (n.state || n.rows) {
        const SC = { running: '#1D4FB3', waiting: '#7A4700', done: '#12694F', idle: '#5F6B66' }, SW = { running: 'Running', waiting: 'Waiting', done: 'Done', idle: 'Idle' };
        let o = `<g transform="translate(${r1(n.x)} ${r1(n.y)})">` + (n.rows ? `<rect class="sym" fill="#1B2320" x="0" y="0" width="24" height="24" rx="2"/>` : n.state === 'waiting' ? `<circle cx="12" cy="12" r="15" fill="#F4B740"/><circle class="sym" fill="#7A4700" cx="12" cy="12" r="8"/>` : `<circle class="sym" fill="#1B2320" cx="12" cy="12" r="11"/>`);
        o += `<text class="nm${n.k === 'worker' ? ' code' : ''}" x="12" y="44" text-anchor="middle">${esc(n.t)}</text>`;
        if (n.rows) n.rows.forEach((r, i) => (o += `<text class="${r[2] === 'waiting' ? 'stw' : 'sb'}" x="12" y="${61 + i * 16}" text-anchor="middle" fill="${SC[r[2]]}">${esc(r[0])} · ${SW[r[2]]}</text>`)) || (o += `<text class="stw" x="12" y="${61 + n.rows.length * 16}" text-anchor="middle" fill="#7A4700">${esc(n.foot)}</text>`);
        else o += `<text class="stw" x="12" y="60" text-anchor="middle" fill="${SC[n.state]}">${SW[n.state]}</text><text class="sb" x="12" y="75" text-anchor="middle">${esc(n.detail || '')}</text>`;
        return o + '</g>';
      }
      if (n.lb) return g + `<text class="nm" x="12" y="40" text-anchor="middle">${esc(n.t)}</text><text class="sb" x="12" y="53" text-anchor="middle">${esc(n.s || '')}</text></g>`;
      return g + `<text class="nm" x="31" y="${n.s ? 10 : 16}">${esc(n.t)}</text>${n.s ? `<text class="sb" x="31" y="23">${esc(n.s)}</text>` : ''}</g>`;
    },
    legendHtml: (H, d) => d.nolegend ? '' : `<g class="legend" transform="translate(44 ${H - 24})">` + [['a', 'Auth'], ['o', 'Orders'], ['c', 'Catalog'], ['s', 'Search'], ['x', 'Entry']].map(([k, t], i) => `<rect x="${i * 92}" y="1" width="22" height="6" rx="3" fill="${HUE[k]}"/><text x="${i * 92 + 28}" y="8">${t}</text>`).join('') + `<text x="486" y="8">Line colour is the owning service. Dotted lines are events.</text></g>`,
  };

  // 3. Blueprint. A drafted sheet: white hairlines on deep blue, monospaced lettering, tiers as full-width bands named in the margin.
  // Nothing is filled except the sheet. Density and precision over warmth.
  const BAND = [['Clients', -0.35, 0.6], ['Edge', 0.6, 2.62], ['Services', 2.62, 3.62], ['Data', 3.62, 4.68], ['Workers', 4.68, 5.78], ['Outside', 5.78, 6.9]];
  SKINS.blueprint = {
    name: 'Blueprint', groups: false,
    G: { mx: 104, my: 30, cw: 117, rh: 100, nw: 108, nh: 50, port: 12, size: (n) => (n.k === 'client' ? [96, 30] : [Math.max(108, n.t.length * 7.4 + 20, (n.s || '').length * 6.1 + 20), n.k === 'store' ? 52 : 44]) },
    css: `
      .cs { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
      .cs .bg { fill: #17365C; } .cs .band { fill: #1D4270; } .cs .band-t { font-size: 12px; font-weight: 600; fill: #A9C4E4; }
      .cs .e { fill: none; stroke: #E8F0FA; stroke-width: 0.9; } .cs .e.main { stroke-width: 2; } .cs .e.dot { stroke-dasharray: 4 3; }
      .cs .ah { fill: none; stroke: #E8F0FA; stroke-width: 1; }
      .cs .plate { fill: #17365C; stroke: #E8F0FA; stroke-width: 0.9; } .cs .in .plate { fill: #1D4270; }
      .cs .nm { font-size: 12px; font-weight: 600; fill: #FFFFFF; } .cs .sb { font-size: 10px; fill: #A9C4E4; }
      .cs .lbl { font-size: 10px; fill: #FFFFFF; paint-order: stroke; stroke: #17365C; stroke-width: 5px; }
      .cs .tick { stroke: #E8F0FA; stroke-width: 0.9; fill: none; } .cs .legend text { font-size: 10px; fill: #A9C4E4; }
      .cs .e.wait { stroke: #FFC857; stroke-width: 2; } .cs .lbl.amber { fill: #FFC857; } .cs .wt { fill: #FFC857; font-weight: 600; } .cs .plate.w { stroke: #FFC857; stroke-width: 2; } .cs .st2 { font-size: 11px; fill: #FFFFFF; }
    `,
    before(d, N, W, H, G) { if (!d.bands) return ''; return BAND.map(([t, a, b], i) => `${i % 2 ? `<rect class="band" x="0" y="${r1(G.my + a * G.rh + G.nh / 2)}" width="${W}" height="${r1((b - a) * G.rh)}"/>` : ''}<text class="band-t" x="20" y="${r1(G.my + (a + b) / 2 * G.rh + G.nh / 2 + 4)}">${t}</text>`).join(''); },
    edge(e) { const q = e.pts[e.pts.length - 1], p = e.pts[e.pts.length - 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l, z = 7;
      return `<path class="e${e.o.main ? ' main' : ''}${e.o.dot ? ' dot' : ''}${e.o.wait ? ' wait' : ''}" d="${pathD(e.pts, 0)}"/><path class="ah"${e.o.wait ? ' style="stroke:#FFC857"' : ''} d="M${r1(q[0] - ux * z - uy * z * 0.5)} ${r1(q[1] - uy * z + ux * z * 0.5)}L${r1(q[0])} ${r1(q[1])}L${r1(q[0] - ux * z + uy * z * 0.5)} ${r1(q[1] - uy * z - ux * z * 0.5)}"/>`; },
    node(n) {
      const { w, h } = n, band = BAND.findIndex(([, a, b]) => n.r >= a && n.r < b); let g = `<g class="${band % 2 ? 'in' : ''}" transform="translate(${r1(n.x)} ${r1(n.y)})">`;
      if (n.k === 'store') g += `<path class="plate" d="M0 7V${h - 7}A${w / 2} 7 0 0 0 ${w} ${h - 7}V7A${w / 2} 7 0 0 0 0 7Z"/><path class="tick" d="M0 7A${w / 2} 7 0 0 0 ${w} 7"/>`;
      else if (n.k === 'client') g += `<rect class="plate" width="${w}" height="${h}" rx="${h / 2}"/>`;
      else g += `<rect class="plate" width="${w}" height="${h}"/>` + (n.k === 'external' ? `<rect class="tick" x="3" y="3" width="${w - 6}" height="${h - 6}"/>` : n.k === 'queue' ? `<path class="tick" d="M${w - 26} ${h - 16}h18v8h-18zM${w - 20} ${h - 16}v8M${w - 14} ${h - 16}v8"/>` : '');
      const ty = n.k === 'client' ? h / 2 + 4 : n.k === 'store' ? 27 : 18;
      if (n.state || n.rows) {
        const SW = { running: 'Running', waiting: 'Waiting', done: 'Done', idle: 'Idle' };
        let o = `<g transform="translate(${r1(n.x)} ${r1(n.y)})"><rect class="plate${n.state === 'waiting' ? ' w' : ''}" width="${w}" height="${h}"/><text class="nm" x="10" y="20">${esc(n.t)}</text><text class="sb" x="10" y="35">${esc(n.s || '')}</text>`;
        if (n.rows) { n.rows.forEach((r, i) => { const y = 52 + i * 58, wt = r[2] === 'waiting'; o += `<rect class="plate${wt ? ' w' : ''}" x="10" y="${y}" width="${w - 20}" height="50"/><text class="nm${wt ? ' wt' : ''}" x="20" y="${y + 21}">${esc(r[0])}</text><text class="sb" x="20" y="${y + 37}">${esc(r[1])}</text><text class="st2${wt ? ' wt' : ''}" x="${w - 20}" y="${y + 21}" text-anchor="end">${SW[r[2]]}</text>`; }); o += `<text class="st2 wt" x="10" y="${h - 14}">${esc(n.foot)}</text>`; }
        else o += `<text class="st2${n.state === 'waiting' ? ' wt' : ''}" x="10" y="56">${SW[n.state]}</text><text class="sb" x="10" y="72">${esc(n.detail || '')}</text>`;
        return o + '</g>';
      }
      return g + `<text class="nm" x="${n.k === 'client' ? w / 2 : 9}" y="${ty}"${n.k === 'client' ? ' text-anchor="middle"' : ''}>${esc(n.t)}</text>${n.s && n.k !== 'client' ? `<text class="sb" x="9" y="${ty + 14}">${esc(n.s)}</text>` : ''}</g>`;
    },
    legendHtml: (H, d) => d.nolegend ? '' : `<g class="legend" transform="translate(104 ${H - 18})"><text x="0" y="0">Heavy line: request path · Dashed: events · Double frame: outside system</text></g>`,
  };

  function draw(el, diagram, skin, opt) {
    const d = D[diagram], S = SKINS[skin], G = S.G, N = place(d, G), E = route(d, N, G);
    const W = (opt && opt.w) || d.w || 1120, H = G.my * 2 + (d.rows - 1) * G.rh + G.nh + (d.nolegend ? 6 : 34);
    let s = `<svg class="cs cs-${skin}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(d.title)}, drawn in the ${S.name} language"><defs>${S.defs || ''}</defs><style>${S.css.replace(/\.cs /g, '.cs-' + skin + ' ')}</style><rect class="bg" width="${W}" height="${H}"/>`;
    let late = '';
    if (S.before) s += S.before(d, N, W, H, G);
    if (S.groups !== false) d.groups.forEach((g) => { const ns = g.ids.map((id) => N[id]), x0 = Math.min(...ns.map((n) => n.x)) - 14, x1 = Math.max(...ns.map((n) => n.x + n.w)) + 14, y0 = Math.min(...ns.map((n) => n.y)) - 26, y1 = Math.max(...ns.map((n) => n.y + n.h)) + 12;
      s += g.frame ? `<rect class="frame" x="${r1(x0 - 8)}" y="${r1(y0 - 6)}" width="${r1(x1 - x0 + 16)}" height="${r1(y1 - y0 + 12)}" rx="2"/><rect class="frame-tab" x="${r1(x0 - 8)}" y="${r1(y0 - 6)}" width="${g.t.length * 7.6 + 24}" height="24" rx="2"/><text class="frame-t" x="${r1(x0 + 4)}" y="${r1(y0 + 11)}">${esc(g.t)}</text>` : `<rect class="grp" x="${r1(x0)}" y="${r1(y0 + 8)}" width="${r1(x1 - x0)}" height="${r1(y1 - y0 - 8)}"/>`; if (!g.frame) late += `<text class="grp-t" x="${r1(x0 + 14)}" y="${r1(y0 + 12.5)}">${esc(g.t)}</text>`; });
    E.forEach((e) => { if (S.edge) { s += S.edge(e); return; } const x = ['wait', 'blocked', 'held', 'go', 'faint'].filter((k) => e.o[k]).map((k) => ' ' + k).join(''), col = e.o.wait || e.o.blocked ? '#B26A00' : e.o.go ? '#1D4FB3' : e.o.faint ? '#9AA39D' : '#121816';
      if (e.o.blocked) { const q = e.pts[e.pts.length - 1]; e.pts = e.pts.slice(0, -1).concat([[q[0] - 14, q[1]]]); s += `<rect x="${r1(q[0] - 16)}" y="${r1(q[1] - 9)}" width="4" height="18" rx="1" fill="#B26A00"/>`; }
      s += `<path class="e${e.o.main ? ' main' : ''}${e.o.dot ? ' dot' : ''}${x}" d="${pathD(e.pts, 7)}"/>${e.o.blocked ? '' : `<path d="${arrow(e.pts, e.o.main || e.o.held ? 9 : 7)}" fill="${col}"/>`}<circle class="pd" cx="${r1(e.pts[0][0])}" cy="${r1(e.pts[0][1])}" r="${e.o.main ? 3 : 2.25}"/>`; });
    E.filter((e) => e.o.label).forEach((e) => { const m = mid(e.pts); s += `<text class="lbl${e.o.wait || e.o.blocked ? ' amber' : ''}" x="${r1(m[0])}" y="${r1(m[1] - 6)}" text-anchor="middle">${esc(e.o.label)}</text>`; });
    s += late;
    Object.values(N).forEach((n) => (s += S.node(n)));
    if (S.legendHtml) s += S.legendHtml(H, d);
    if (S.legend && !d.nolegend) { let x = 36; s += `<g class="legend" transform="translate(0 ${H - 26})">`; S.legend.forEach(([cls, t]) => { s += cls === 'hatch' ? `<rect class="sw" x="${x}" y="0" width="18" height="12" fill="url(#cs-hatch)"/>` : cls === 'cap' ? `<ellipse class="sw" cx="${x + 9}" cy="6" rx="9" ry="5" fill="#D5D9D3"/>` : `<rect class="sw" x="${x}" y="0" width="18" height="12" fill="${cls.includes('k-edge') ? '#121816' : '#fff'}"/>`; s += `<text x="${x + 24}" y="10.5">${esc(t)}</text>`; x += 34 + t.length * 6.3 + 18; }); s += '</g>'; }
    el.innerHTML = s + '</svg>';
  }
  // ---------- explorer: a tree beside the picture; opening a part zooms into the diagram drawn inside it ----------
  const TREE = [
    ['Clients', ['Web app', 'Mobile app']], ['Edge', ['CDN', 'API gateway']],
    ['Services', ['Auth', ['Orders', 'orders'], 'Catalog', 'Search']],
    ['Data', ['Users', 'Sessions', 'Orders', 'order.events', 'Catalog', 'Cache', 'Search index', 'Orders replica']],
    ['Background work', ['Fulfilment', 'Notifier', 'Indexer']], ['Outside', ['Payments', 'Warehouse', 'Mail']],
  ];
  const LEVEL = {
    platform: { t: 'Shop platform', n: '23 parts', up: null, w: 1120 },
    orders: { t: 'Orders', n: '6 parts inside', up: 'platform', w: 840, phone: 'ordersPhone', kids: ['HTTP handler', 'Validator', 'Pricing', ['Payment client', 'payclient'], 'Order writer', 'Outbox relay'], origin: '34% 49%' },
    payclient: { t: 'Payment client', n: '4 parts inside', up: 'orders', w: 680, phone: 'payclientPhone', kids: ['Request builder', 'Idempotency keys', 'Retry policy', 'Circuit breaker'], origin: '68% 52%' },
  };
  function explorer(el, opt) {
    let at = (opt && opt.at) || 'platform', from = null;
    const phone = !!(opt && opt.phone);
    const chain = (id) => (id ? chain(LEVEL[id].up).concat(id) : []);
    const paint = () => {
      const open = chain(at), L = LEVEL[at];
      const branch = (id) => { const l = LEVEL[id], here = id === at, shown = open.includes(id);
        return `<li><button type="button" data-open="${id}" class="ex-open${here ? ' is-here' : ''}"${here ? ' aria-current="true"' : ''}>${esc(l.t)} <span>${l.n}</span></button><ul${shown ? '' : ' hidden'}>${l.kids.map((k) => (Array.isArray(k) ? branch(k[1]) : `<li>${esc(k)}</li>`)).join('')}</ul></li>`; };
      const item = (x) => (Array.isArray(x) ? branch(x[1]) : `<li>${esc(x)}</li>`);
      const list = `<button type="button" data-open="platform" class="ex-root${at === 'platform' ? ' is-here' : ''}"${at === 'platform' ? ' aria-current="true"' : ''}>Shop platform <span>23 parts</span></button>` +
        TREE.map(([g, xs]) => `<details${g === 'Services' ? ' open' : ''}><summary>${esc(g)} <span>${xs.length}</span></summary><ul>${xs.map(item).join('')}</ul></details>`).join('');
      const tree = phone ? `<details class="ex-tree ex-fold"><summary>All parts</summary>${list}</details>` : `<nav class="ex-tree" aria-label="Parts of this system">${list}</nav>`;
      const path = `<p class="ex-path">${open.map((id) => (id === at ? `<b>${esc(LEVEL[id].t)}</b>` : `<button type="button" data-open="${id}">${esc(LEVEL[id].t)}</button>`)).join(' / ')}</p>`;
      const note = at === 'platform' ? 'Orders has its own diagram. Open it from the picture or from the list.' : 'Dashed parts live outside ' + esc(L.t) + '. They are shown so every line that leaves it still ends somewhere.' + (phone && !L.phone ? ' The picture keeps its size and scrolls sideways.' : '');
      el.innerHTML = `<div class="ex${phone ? ' ex--phone' : ''}">${phone ? '' : tree}<div class="ex-main">${path}<div class="ex-scroll"${phone ? ' tabindex="0"' : ''}><div class="ex-stage${from ? ' ' + from : ''}"></div></div><p class="ex-note">${note}</p>${phone ? tree : ''}</div></div>`;
      const stage = el.querySelector('.ex-stage');
      const fits = phone && L.phone;
      draw(stage, fits ? L.phone : at, 'switchboard', { w: fits ? 360 : L.w });
      const svg = stage.querySelector('svg');
      if (!phone || fits) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%'; svg.style.maxWidth = (fits ? 360 : L.w) + 'px'; svg.style.height = 'auto'; }
      // the zoom starts from (or returns to) where the opened part sits on its parent's map
      stage.style.transformOrigin = (from === 'zoom-in' ? L.origin : '50% 50%') || '50% 50%';
      stage.querySelectorAll('g[data-open]').forEach((hit) => { hit.setAttribute('tabindex', '0'); hit.setAttribute('role', 'button'); hit.setAttribute('aria-label', 'Open ' + LEVEL[hit.dataset.open].t + ': ' + LEVEL[hit.dataset.open].n); });
    };
    el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-open]'); if (!b || b.dataset.open === at) return; from = chain(b.dataset.open).length > chain(at).length ? 'zoom-in' : 'zoom-out'; at = b.dataset.open; paint(); });
    el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('g[data-open]')) ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    paint();
  }
  window.Comps = { draw, explorer, D, SKINS };
})();
