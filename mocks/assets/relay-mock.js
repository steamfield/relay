/* Relay design mock renderer.
 *
 * THROWAWAY DESIGN TOOLING, not the product. It exists so every mock in this pack is drawn
 * from the unchanged scenario sources by the same rules, at any width, step or instant.
 * Plan 02 decides the real parser and layout engine. Rules a real renderer would need are
 * marked RULE. Anything positioned by a per-scene exception is marked EXCEPTION (there are none
 * in this file; see mocks/README.md for the list of rules and their known limits).
 */
(function () {
  'use strict';

  const SANS = '"Seravek","Atkinson Hyperlegible Next","Gill Sans Nova","Segoe UI",system-ui,sans-serif';
  const MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
  const TY = {
    name: { s: 15, lh: 20, w: 600 },
    sub: { s: 13, lh: 18, w: 400 },
    stat: { s: 13, lh: 18, w: 500 },
    det: { s: 13, lh: 18, w: 400 },
    grp: { s: 14, lh: 20, w: 500 },
    lbl: { s: 13, lh: 16, w: 500 },
  };
  const CHANGE_WORD = { added: '+ New', removed: '− Removed', changed: '~ Changed' };
  const STATE_WORD = { idle: 'Idle', running: 'Running', waiting: 'Waiting', done: 'Done', failed: 'Failed' };
  const TRAVEL = 700;

  // RULE: text with no capitals is an identifier or command and is set in mono, one px smaller.
  const isCode = (s) => !/[A-Z]/.test(s) && /[a-z]/.test(s);
  const cv = document.createElement('canvas').getContext('2d');
  const fontOf = (t, code) => `${t.w} ${code ? t.s - 1 : t.s}px ${code ? MONO : SANS}`;
  function tw(text, t, code) {
    if (code === undefined) code = isCode(text);
    cv.font = fontOf(t, code);
    return cv.measureText(text).width;
  }
  // RULE: wrap at spaces, then after - _ / . , then at graphemes. Never shrink, never ellipsize.
  let HARD = 0; // counts breaks made inside a word, so a layout can be rejected for them
  function wrap(text, t, maxW) {
    const code = isCode(text);
    if (!isFinite(maxW) || tw(text, t, code) <= maxW) return [text];
    const out = [];
    let cur = '';
    for (let tk of text.split(/(?<=[\s\-_/.])/)) {
      if (tw((cur + tk).trimEnd(), t, code) <= maxW) { cur += tk; continue; }
      if (cur) { out.push(cur.trimEnd()); cur = ''; }
      while (tw(tk.trimEnd(), t, code) > maxW && tk.length > 1) {
        let i = tk.length - 1;
        while (i > 1 && tw(tk.slice(0, i), t, code) > maxW) i--;
        out.push(tk.slice(0, i));
        tk = tk.slice(i); HARD++;
      }
      cur = tk;
    }
    if (cur.trim()) out.push(cur.trimEnd());
    return out;
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const r1 = (n) => Math.round(n * 10) / 10;

  /* ───────────────────────── source ───────────────────────── */

  function parse(src) {
    const M = { dir: 'LR', nodes: [], byId: {}, edges: [], groups: [], steps: [], summary: null, poster: null, story: false };
    let group = null, step = null, phase = null;
    const node = (tok) => {
      const m = tok.trim().match(/^([A-Za-z][A-Za-z0-9_]*)([\s\S]*)$/);
      const id = m[1], rest = m[2].trim();
      let n = M.byId[id];
      if (!n) { n = M.byId[id] = { id, title: id, shape: 'rect', group: null, rows: null, subtitle: null, kind: null, plain: null, change: null, ask: null }; M.nodes.push(n); }
      let mm;
      if (rest) {
        if ((mm = rest.match(/^\[\((.*)\)\]$/))) { n.shape = 'store'; n.title = mm[1]; }
        else if ((mm = rest.match(/^\{(.*)\}$/))) { n.shape = 'decision'; n.title = mm[1]; }
        else if ((mm = rest.match(/^\["(.*)"\]$/) || rest.match(/^\[(.*)\]$/))) { n.title = mm[1]; }
        else if ((mm = rest.match(/^\((.*)\)$/))) { n.shape = 'round'; n.title = mm[1]; }
      }
      if (group && !n.group) { n.group = group.id; group.members.push(id); }
      return id;
    };
    const args = (s) => { const a = []; s.replace(/"((?:\\.|[^"\\])*)"|(\S+)/g, (_, q, w) => a.push(q !== undefined ? { q: q.replace(/\\(.)/g, '$1') } : w)); return a; };
    const directive = (s) => {
      const [cmd, ...a] = args(s);
      const str = (x) => (x && x.q !== undefined ? x.q : null);
      if (cmd === 'relay') M.story = true;
      else if (cmd === 'summary') M.summary = str(a[0]);
      else if (cmd === 'kind') M.byId[a[0]].kind = a[1];
      else if (cmd === 'subtitle') M.byId[a[0]].subtitle = str(a[1]);
      // Human-and-agent directives. plain: what the part does, in words a non-technical reader knows. change: a proposed edit. ask: a question for the reader.
      else if (cmd === 'plain') { const n = M.byId[a[0]]; if (a.length > 2) { n.plainName = str(a[1]); n.plain = str(a[2]); } else n.plain = str(a[1]); }
      // change <id> added|removed|changed "why"   or   change <a> -> <b> added|removed "why"
      else if (cmd === 'change') { if (a[1] === '->') { const e = M.edges.find((x) => x.from === a[0] && x.to === a[2]); e.change = a[3]; e.why = str(a[4]); } else { M.byId[a[0]].change = a[1]; M.byId[a[0]].why = str(a[2]); } }
      // ask <decision id> <part id> "question" "option" "option" ...  The decision id is stable across revisions.
      else if (cmd === 'ask') { M.asks = M.asks || []; M.asks.push({ key: a[0], id: a[1], q: str(a[2]), opts: a.slice(3).map(str) }); }
      else if (cmd === 'answer') { const k = M.asks.find((x) => x.key === a[0]); k.answer = str(a[1]); k.by = str(a[2]); }
      else if (cmd === 'fact') { M.facts = M.facts || []; M.facts.push({ status: a[0], text: str(a[1]) }); }
      else if (cmd === 'rows') M.byId[a[0]].rows = a.slice(1);
      else if (cmd === 'poster') M.poster = a[0];
      else if (cmd === 'step') { phase = { sends: [], writes: [] }; step = { id: a[0], caption: str(a[1]), dur: a[2] === 'for' ? parseInt(a[3], 10) : null, phases: [phase] }; M.steps.push(step); }
      else if (cmd === 'then') { phase = { sends: [], writes: [] }; step.phases.push(phase); }
      else if (cmd === 'send') phase.sends.push({ from: a[0], to: a[2], label: str(a[3]), tone: typeof a[4] === 'string' ? a[4] : null });
      else if (cmd === 'owner') phase.writes.push({ type: 'owner', id: a[0], owner: a[1] === '-' ? null : a[1] });
      else if (cmd === 'state') phase.writes.push({ type: 'state', id: a[0], state: a[1], detail: str(a[2]) });
    };
    for (const raw of src.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('%%@')) { directive(line.slice(3)); continue; }
      if (line.startsWith('%%')) continue;
      let m;
      if ((m = line.match(/^(flowchart|graph)\s+(LR|RL|TB|TD|BT)$/))) { M.dir = m[2] === 'TD' ? 'TB' : m[2]; continue; }
      if ((m = line.match(/^subgraph\s+(\w+)\[(.*)\]$/))) { group = { id: m[1], title: m[2], members: [] }; M.groups.push(group); continue; }
      if (line === 'end') { group = null; continue; }
      const parts = line.split(/\s+(-->|-\.->|==>)(?:\|([^|]*)\|)?\s+/);
      let prev = node(parts[0]);
      for (let i = 1; i < parts.length; i += 3) {
        const id = node(parts[i + 2]);
        M.edges.push({ from: prev, to: id, dotted: parts[i] === '-.->', heavy: parts[i] === '==>', label: parts[i + 1] || null, key: prev + '>' + id });
        prev = id;
      }
    }
    compile(M);
    return M;
  }

  function compile(M) {
    const title = (id) => M.byId[id].title;
    M.nodes.forEach((n) => { const dup = M.nodes.filter((o) => o.title === n.title).length > 1, g = n.group && M.groups.find((x) => x.id === n.group); n.say = dup && g ? `${n.title} in ${g.title}` : n.title; });
    M.nodes.forEach((n) => { n.states = new Set(); n.details = new Set(); n.owners = new Set(); n.hasStatus = false; n.hasOwner = false; });
    let cur = {};
    M.nodes.forEach((n) => (cur[n.id] = { state: 'idle', detail: null, owner: null }));
    let t = 0;
    const link = (s) => {
      const f = M.edges.find((e) => e.from === s.from && e.to === s.to);
      if (f) return { key: f.key, rev: false };
      const b = M.edges.find((e) => e.from === s.to && e.to === s.from);
      return { key: b.key, rev: true };
    };
    M.steps.forEach((s, i) => {
      s.index = i; s.start = t; s.before = cur;
      let pt = t;
      s.phases.forEach((p, pi) => {
        p.index = pi; p.depart = pt; p.arrive = pt + (p.sends.length ? TRAVEL : 0); pt = p.arrive;
        p.sends.forEach((sd) => Object.assign(sd, link(sd), { phase: pi }));
        const next = {};
        for (const k in cur) next[k] = Object.assign({}, cur[k]);
        p.writes.forEach((w) => {
          const n = M.byId[w.id];
          if (w.type === 'state') { next[w.id].state = w.state; next[w.id].detail = w.detail; n.hasStatus = true; n.states.add(w.state); if (w.detail) n.details.add(w.detail); }
          else { next[w.id].owner = w.owner; n.hasOwner = true; if (w.owner) n.owners.add(title(w.owner)); }
        });
        cur = next; p.after = cur;
      });
      s.settle = pt;
      s.dur = s.dur || Math.max(3200, pt - t + 1500);
      t += s.dur; s.end = t; s.after = cur;
    });
    M.total = t;
    M.nodes.forEach((n) => { if (n.rows) n.rows.forEach((id) => { M.byId[id].hasStatus = true; M.byId[id].states.add('idle'); }); if (n.hasStatus) n.states.add('idle'); });
  }

  function frameAt(M, t) {
    if (!M.steps.length) return null;
    t = Math.max(0, Math.min(t, M.total));
    let step = M.steps[M.steps.length - 1];
    for (const s of M.steps) if (t >= s.start && t < s.end) { step = s; break; }
    let snap = step.before, flights = [], landed = [];
    for (const p of step.phases) {
      if (t >= p.arrive) { snap = p.after; landed = landed.concat(p.sends); }
      else { if (p.sends.length && t >= p.depart) flights = p.sends.map((s) => Object.assign({}, s, { p: (t - p.depart) / TRAVEL })); break; }
    }
    return { t, step, snap, flights, landed, settled: t >= step.settle, progress: (t - step.start) / step.dur };
  }
  const settledTime = (M, stepId) => M.steps.find((s) => s.id === stepId).settle;

  /* ───────────────────────── node measurement ───────────────────────── */

  const roleGlyph = (n) => (n.kind && n.kind !== 'service' ? n.kind : null);

  function buildNode(n, M, D, innerW, alignedRows) {
    const P = D.pad, parts = [], h0 = HARD;
    let y = P, wmax = 0;
    const push = (p, w) => { parts.push(p); wmax = Math.max(wmax, w || 0); };
    if (n.shape === 'decision') {
      const lines = wrap(n.title, TY.name, Math.min(innerW, 150));
      const textW = Math.max(...lines.map((l) => tw(l, TY.name)));
      const th = lines.length * TY.name.lh;
      const w = Math.max(textW + 76, 150), h = Math.max(68, Math.ceil(th / (1 - textW / w)) + 8);
      lines.forEach((l, i) => parts.push({ t: 'name', code: isCode(n.title), text: l, x: w / 2, y: h / 2 - th / 2 + i * TY.name.lh, mid: true }));
      return { w, h, natInner: w - 2 * P, parts, fixed: true, hard: HARD - h0 };
    }
    if (n.shape === 'store') y += 10;
    const glyph = roleGlyph(n);
    const lead = glyph && !D.compact ? 24 : 0;
    const top = y;
    const nameLines = wrap(n.title, TY.name, innerW - lead);
    nameLines.forEach((l) => { push({ t: 'name', code: isCode(n.title), text: l, x: lead, y }, lead + tw(l, TY.name, isCode(n.title)) + (glyph && D.compact ? 22 : 0)); y += TY.name.lh; });
    if (glyph) parts.push({ t: 'glyph', g: glyph, y: top + 2, right: D.compact });
    const V = M.view || {};
    // RULE: in plain-words view the plain line replaces the technical subtitle and is set in the text face, never mono.
    const sub = V.plain && n.plain ? n.plain : n.subtitle, subCode = !(V.plain && n.plain) && isCode(n.subtitle || '');
    if (sub) wrap(sub, TY.sub, V.plain ? Math.min(innerW, 190) : innerW).forEach((l) => { push({ t: 'sub', code: subCode, text: l, x: 0, y }, tw(l, TY.sub, subCode)); y += TY.sub.lh; });
    // Shared handle: the id both a person and an agent use to point at this part.
    if (V.ids) { push({ t: 'handle', text: n.id, x: 0, y: y + 4 }, tw(n.id, TY.sub, true) + 14); y += 26; }
    if (n.change) { const word = CHANGE_WORD[n.change]; push({ t: 'change', kind: n.change, text: word, x: 0, y: y + 4 }, tw(word, TY.stat, false) + 16); y += 28; }
    let rowsTop = null, rowH = 0, footY = null;
    if (n.rows) {
      const two = D.compact; // RULE: at compact density a row is two lines, name then state
      const nameW = Math.max(...n.rows.map((id) => tw(M.byId[id].title, TY.det)));
      const stW = Math.max(...Object.values(STATE_WORD).map((w) => tw(w, TY.stat, false)));
      wmax = Math.max(wmax, two ? 20 + Math.max(nameW, stW) + 8 : 20 + nameW + 20 + stW + 8);
      y += 10; rowsTop = y;
      if (alignedRows) y += alignedRows;
      else { rowH = two ? 44 : 30; y += rowH * n.rows.length; }
      if (n.details.size) {
        const dw = Math.max(...[...n.details].map((d) => tw(d, TY.stat, false)));
        wmax = Math.max(wmax, 20 + dw + 16);
        y += 10; footY = y; y += 30;
      }
    } else if (n.hasStatus) {
      y += 4;
      const sw = Math.max(...[...n.states].map((s) => tw(STATE_WORD[s], TY.stat, false)));
      push({ t: 'status', y }, 20 + sw); y += TY.stat.lh;
      if (n.details.size) {
        const dx = D.compact ? 0 : 20;
        const k = Math.max(...[...n.details].map((d) => wrap(d, TY.det, innerW - dx).length));
        const dw = Math.max(...[...n.details].map((d) => Math.max(...wrap(d, TY.det, innerW - dx).map((l) => tw(l, TY.det)))));
        push({ t: 'detail', x: dx, y, lines: k }, dx + dw); y += TY.det.lh * k;
      }
    }
    if (n.hasOwner) {
      y += 8;
      const texts = ['Free', ...[...n.owners].map((o) => 'Held by ' + o)];
      const k = Math.max(...texts.map((s) => wrap(s, TY.det, innerW - 22).length));
      const ow = Math.max(...texts.map((s) => Math.max(...wrap(s, TY.det, innerW - 22).map((l) => tw(l, TY.stat, false) * 1.06))));
      push({ t: 'owner', y, lines: k }, 22 + ow); y += 6 + TY.det.lh * k;
    }
    const inner = isFinite(innerW) ? innerW : Math.ceil(wmax);
    return { w: Math.max(inner, 72) + 2 * P, h: y + P, natInner: Math.ceil(wmax), parts, rowsTop, rowH, footY, hard: HARD - h0, hideGlyph: glyph && D.compact && (nameLines.length > 1 || (isFinite(innerW) && Math.max(...nameLines.map((l) => tw(l, TY.name))) + 22 > innerW)) };
  }

  /* ───────────────────────── layout ───────────────────────── */

  function ranksOf(M) {
    const rank = {};
    M.nodes.forEach((n) => (rank[n.id] = 0));
    // RULE: an edge that closes a cycle is a return edge. It does not set ranks and is drawn in its own outer lane.
    const seen = {}, walk = (id) => { seen[id] = 1; M.edges.filter((e) => e.from === id).forEach((e) => { if (seen[e.to] === 1) e.back = true; else if (!seen[e.to]) walk(e.to); }); seen[id] = 2; };
    M.edges.forEach((e) => (e.back = false));
    M.nodes.forEach((n) => { if (!seen[n.id]) walk(n.id); });
    for (let i = 0; i < M.nodes.length; i++) M.edges.forEach((e) => { if (!e.back && rank[e.to] < rank[e.from] + 1) rank[e.to] = rank[e.from] + 1; });
    // RULE: a part nothing points at sits one rank above what it feeds, not at the top of the drawing, so its link stays short.
    M.nodes.forEach((n) => { const out = M.edges.filter((e) => e.from === n.id && !e.back); if (out.length && !M.edges.some((e) => e.to === n.id)) rank[n.id] = Math.max(0, Math.min(...out.map((e) => rank[e.to])) - 1); });
    return rank;
  }

  // RULE: try arrangements from widest to narrowest and take the first that fits the container.
  function layout(M, opt) {
    const compact = opt.W < 480;
    const D = compact
      ? { compact, pad: 10, gap: 10, PP: 12, CH: 10, inset: 8, head: 26, Z: 18 }
      : { compact, pad: 12, gap: 16, PP: 16, CH: 12, inset: 16, head: 30, Z: 22 };
    // RULE: a plain graph has no state lines to fill its parts, so it gets more room inside each part and between ranks.
    if (!compact && !M.steps.length) { D.pad = 16; D.Z = 40; }
    const base = opt.treat === 'B' ? 'curve' : 'ortho';
    const rank = ranksOf(M);
    const maxRank = Math.max(...Object.values(rank));
    const rowsNode = M.nodes.find((n) => n.rows && n.rows.every((id) => rank[id] === rank[n.id] + 1));
    const tries = [];
    if (M.dir === 'LR') {
      tries.push({ o: 'LR', route: base });
      if (opt.treat !== 'B') tries.push({ o: 'LR', route: 'rail' });
      if (rowsNode && rank[rowsNode.id] === 1) tries.push({ o: 'LR', route: base, fold: true });
      const foldable = !!(rowsNode && rank[rowsNode.id] === 1 && maxRank > 1);
      if (foldable) tries.push({ o: 'LR', route: opt.treat === 'B' ? 'curve' : 'rail', fold: true, shrink: true });
      tries.push({ o: 'TB', route: base });
      tries.push({ o: 'LR', route: opt.treat === 'B' ? 'curve' : 'rail', fold: foldable, shrink: true });
    } else {
      tries.push({ o: 'TB', route: base }, { o: 'TB', route: base, shrink: true });
    }
    if (opt.force) return arrange(M, D, opt, rank, Object.assign({}, tries.find((t) => t.o === opt.force.o && !!t.fold === !!opt.force.fold) || tries[0], opt.force));
    let L;
    for (const tr of tries) { L = arrange(M, D, opt, rank, tr); if (L.w <= opt.W + 0.5) break; }
    // RULE: if a top-to-bottom drawing still overhangs because a wide node sits off-centre under its feeder, tighten the per-rank budget by the overhang and lay out again.
    for (let i = 0; i < 4 && !L.LR && L.w > opt.W + 0.5; i++) { const tr = tries[tries.length - 1]; tr.trim = (tr.trim || 0) + Math.ceil(L.w - opt.W); L = arrange(M, D, opt, rank, tr); }
    // RULE: never break a name inside a word to keep a side-by-side arrangement. If the chosen arrangement does, stack the ranks top to bottom instead.
    // A node is broken when its name or description had to be split inside a word to fit its card.
    const broken = (X) => Object.values(X.N).filter((g) => g.b.hard > 0).length;
    if (L.LR && broken(L)) {
      // RULE: before stacking everything, fold more of a leading chain above so that the last ranks keep each node beside what it feeds.
      const single = (r) => M.nodes.filter((n) => rank[n.id] === r).length === 1;
      let chain = 0; while (chain < maxRank - 1 && single(chain)) chain++;
      for (let k = 2; k <= chain && broken(L); k++) for (const shrink of [false, true]) { const F = arrange(M, D, opt, rank, { o: 'LR', route: base, fold: k, shrink }); if (F.w <= opt.W + 0.5 && !broken(F)) { L = F; break; } }
    }
    if (L.LR && broken(L)) {
      const tr = { o: 'TB', route: base, shrink: true };
      let T = arrange(M, D, opt, rank, tr);
      for (let i = 0; i < 4 && T.w > opt.W + 0.5; i++) { tr.trim = (tr.trim || 0) + Math.ceil(T.w - opt.W); T = arrange(M, D, opt, rank, tr); }
      if (T.w <= opt.W + 0.5 && broken(T) < broken(L)) L = T;
    }
    L.broken = broken(L);
    return L;
  }

  function arrange(M, D, opt0, rank0, tr) {
    const LR = tr.o === 'LR';
    const opt = Object.assign({}, opt0, { W: opt0.W - 4 }); // 2 px of bleed each side for strokes
    const rank = Object.assign({}, rank0);
    let folded = [];
    // fold: true folds the first rank, a number folds that many leading single-node ranks
    const kFold = tr.fold === true ? 1 : tr.fold || 0;
    if (kFold) { folded = M.nodes.filter((n) => rank[n.id] < kFold).sort((a, b) => rank[b.id] - rank[a.id]); M.nodes.forEach((n) => (rank[n.id] -= kFold)); }
    const foldRail = kFold > 0 && folded.length && M.edges.filter((e) => e.from === folded[0].id && rank[e.to] >= 0).length > 1;
    if (foldRail) opt.W -= 16;
    const live = M.nodes.filter((n) => rank[n.id] >= 0);
    const R = Math.max(...live.map((n) => rank[n.id])) + 1;
    const ranks = Array.from({ length: R }, (_, r) => live.filter((n) => rank[n.id] === r));
    const N = {}; // id -> geometry
    const alignedNode = LR ? M.nodes.find((n) => n.rows && rank[n.id] >= 0 && n.rows.every((id) => rank[id] === rank[n.id] + 1)) : null;

    const edgesAdj = (r) => M.edges.filter((e) => rank[e.to] === r + 1 && rank[e.from] >= 0 && rank[e.from] <= r);
    const sideLane = (e) => rank[e.to] - rank[e.from] > 1; // refined below once positions exist

    // 1. natural sizes, then assigned widths
    const nat = {};
    M.nodes.forEach((n) => (nat[n.id] = buildNode(n, M, D, Infinity)));
    const grpOf = (r) => { const g = ranks[r][0] && ranks[r][0].group; return g && ranks[r].every((n) => n.group === g) ? M.groups.find((x) => x.id === g) : null; };
    const gi = (r) => (grpOf(r) ? D.inset : 0);
    // RULE: a group that is not a whole rank is drawn as a band around its members. Neighbours in other bands are pushed apart so two bands never touch.
    const wholeIds = new Set(ranks.map((_, r) => grpOf(r)).filter(Boolean).map((g) => g.id));
    const bandOf = (n) => (n.group && !wholeIds.has(n.group) ? n.group : null);
    const bandStart = (r) => ranks[r].some((n) => bandOf(n) && Math.min(...M.groups.find((g) => g.id === n.group).members.filter((id) => rank[id] >= 0).map((id) => rank[id])) === r);

    // callout room: widest message label crossing each gutter
    const calloutW = (r) => {
      let w = 0;
      M.steps.forEach((s) => s.phases.forEach((p) => p.sends.forEach((sd) => {
        const e = M.edges.find((x) => x.key === sd.key);
        if (rank[e.from] < 0 || rank[e.to] !== r + 1) return;
        const txt = sd.tone === 'blocked' ? 'Blocked: ' + (sd.label || '') : sd.label;
        if (txt) w = Math.max(w, tw(txt, TY.lbl, false) + (sd.tone ? 28 : 22));
      })));
      return w;
    };
    const chan = (r) => {
      const es = edgesAdj(r);
      if (tr.route === 'rail') return new Set(es.map((e) => e.to)).size;
      return es.length;
    };
    const gutter = (r, Z) => 2 * Z + Math.max(0, chan(r) - 1) * D.CH;

    let rankW = ranks.map((ns) => Math.max(...ns.map((n) => nat[n.id].w)));
    const fixedTotal = (Z) => { let s = 0; for (let r = 0; r < R; r++) { s += 2 * gi(r); if (r < R - 1) s += gutter(r, Z); } return s; };
    let Zs = Array(R).fill(D.Z);
    if (LR) {
      let total = rankW.reduce((a, b) => a + b, 0) + fixedTotal(D.Z);
      if (tr.shrink && total > opt.W) {
        const avail = opt.W - fixedTotal(D.Z), sum = rankW.reduce((a, b) => a + b, 0);
        rankW = rankW.map((w) => Math.floor((w * avail) / sum));
        total = opt.W;
      }
      // RULE: spend spare width on callout room beside the ports, up to the widest message label.
      if (R > 1 && total < opt.W) {
        const want = ranks.slice(0, -1).map((_, r) => Math.max(0, Math.min(calloutW(r) + 26, 140) - D.Z));
        const need = want.reduce((a, b) => a + 2 * b, 0);
        const f = need ? Math.min(1, (opt.W - total) / need) : 0;
        Zs = want.map((w) => D.Z + Math.floor(w * f));
      }
    }
    // build final node boxes
    live.forEach((n) => {
      let b = nat[n.id];
      if (LR) { const inner = rankW[rank[n.id]] - 2 * D.pad; b = b.fixed ? b : buildNode(n, M, D, inner); }
      N[n.id] = { n, w: b.w, h: b.h, b };
    });
    if (!LR) {
      // TB: peers in a rank share height; shrink widths per rank when needed
      ranks.forEach((ns) => {
        const nLong = M.edges.filter(sideLane).length;
        const maxW = opt.W - 2 * gi(rank[ns[0].id]) - (nLong ? 52 + 14 * (nLong - 1) : 0) - (tr.trim || 0);
        let sum = ns.reduce((a, n) => a + N[n.id].w, 0) + (ns.length - 1) * D.gap;
        let cap = Infinity;
        if (sum > maxW) { const ws = ns.map((n) => N[n.id].w).sort((x, y) => x - y); let left = maxW - (ns.length - 1) * D.gap; for (let i = 0; i < ws.length; i++) { const share = left / (ws.length - i); if (ws[i] <= share) left -= ws[i]; else { cap = Math.floor(share); break; } } }
        if (sum > maxW) ns.forEach((n) => { if (N[n.id].b.fixed || N[n.id].w <= cap) return; const w = cap; const b = buildNode(n, M, D, w - 2 * D.pad); N[n.id] = { n, w: b.w, h: b.h, b }; });
        const h = Math.max(...ns.map((n) => N[n.id].h));
        ns.forEach((n) => { if (!N[n.id].b.fixed) N[n.id].h = h; });
      });
    } else {
      ranks.forEach((ns) => ns.forEach((n) => { if (!N[n.id].b.fixed) N[n.id].w = rankW[rank[n.id]]; }));
    }
    // aligned rows: the summary node's rows take the height of the neighbours they mirror
    if (alignedNode) {
      const hs = alignedNode.rows.map((id) => N[id].h);
      const span = hs.reduce((a, b) => a + b, 0) + (hs.length - 1) * D.gap;
      const b = buildNode(alignedNode, M, D, N[alignedNode.id].w - 2 * D.pad, span);
      N[alignedNode.id] = { n: alignedNode, w: N[alignedNode.id].w, h: b.h, b, aligned: true };
    }

    // 2. abstract main / cross coordinates
    const ms = (id) => (LR ? N[id].w : N[id].h), cs = (id) => (LR ? N[id].h : N[id].w);
    const thick = ranks.map((ns) => Math.max(...ns.map((n) => ms(n.id))));
    const rm = [];
    let m = 0;
    const gut = [];
    for (let r = 0; r < R; r++) {
      const head = !LR && grpOf(r) ? D.head : !LR && bandStart(r) ? D.head + D.inset : 0;
      m += gi(r) + head; rm[r] = m; m += thick[r] + gi(r);
      if (r < R - 1) {
        const lab = !LR && edgesAdj(r).some((e) => e.label) ? 8 : 0;
        const g = LR ? gutter(r, Zs[r]) : gutter(r, 20 + lab);
        gut[r] = { m0: m, m1: m + g, Z: LR ? Zs[r] : 20 + lab }; m += g;
      }
    }
    live.forEach((n) => { N[n.id].m = rm[rank[n.id]] + (LR ? 0 : (thick[rank[n.id]] - ms(n.id)) / 2); });
    // RULE: a rank of several peers centres on the block it is fed from; a single node sits at the mean of its feeders.
    const ctr = (id) => N[id].c + cs(id) / 2;
    ranks.forEach((ns, r) => {
      const preds = (n) => M.edges.filter((e) => e.to === n.id && rank[e.from] >= 0 && rank[e.from] < r).map((e) => e.from);
      let pos = 0;
      ns.forEach((n, i) => { if (i && bandOf(ns[i - 1]) !== bandOf(n)) pos += 2 * D.inset + (LR ? D.head : 0); N[n.id].c = pos; pos += cs(n.id) + D.gap; });
      let want = 0;
      const all = [...new Set(ns.flatMap(preds))];
      if (all.length) {
        if (ns.length > 1) { const lo = Math.min(...all.map((id) => N[id].c)), hi = Math.max(...all.map((id) => N[id].c + cs(id))); want = (lo + hi) / 2; }
        else { const p = preds(ns[0]); want = p.reduce((a, id) => a + ctr(id), 0) / p.length; }
      }
      const have = (N[ns[0].id].c + N[ns[ns.length - 1].id].c + cs(ns[ns.length - 1].id)) / 2;
      ns.forEach((n) => (N[n.id].c += want - have));
    });
    if (alignedNode) {
      const a = N[alignedNode.id];
      let y = a.c + a.b.rowsTop;
      a.rowSlots = alignedNode.rows.map((id) => { const s = { id, y: y - a.c, h: N[id].h }; N[id].c = y; y += N[id].h + D.gap; return s; });
      // feeders of the summary node re-centre on it
      ranks.forEach((ns, r) => { if (r < rank[alignedNode.id]) ns.forEach((n) => { if (ns.length === 1) N[n.id].c = ctr(alignedNode.id) - cs(n.id) / 2; }); });
    }
    live.forEach((n) => { const g = N[n.id]; if (n.rows && !g.aligned) g.rowSlots = n.rows.map((id, i) => ({ id, y: g.b.rowsTop + i * g.b.rowH, h: g.b.rowH })); });

    // 3. ports and routes, in abstract (m, c)
    const E = M.edges.filter((e) => rank[e.from] >= 0 && rank[e.to] >= 0).map((e) => ({ e, long: rank[e.to] - rank[e.from] > 1 }));
    const blocked = (c, r0, r1) => { for (let r = r0 + 1; r < r1; r++) for (const n of ranks[r]) if (c > N[n.id].c - 12 && c < N[n.id].c + cs(n.id) + 12) return true; return false; };
    E.forEach((x) => { x.side = !!x.e.back || (x.long && blocked(ctr(x.e.from), rank[x.e.from], rank[x.e.to])); });
    const pitch = (id, k) => Math.min(D.PP, (cs(id) - 20) / Math.max(1, k - 1));
    live.forEach((n) => {
      const g = N[n.id];
      const outs = E.filter((x) => x.e.from === n.id && !x.side).sort((a, b) => ctr(a.e.to) - ctr(b.e.to));
      const ins = E.filter((x) => x.e.to === n.id && !x.side).sort((a, b) => ctr(a.e.from) - ctr(b.e.from));
      outs.forEach((x, i) => {
        const slot = g.rowSlots && g.aligned && g.rowSlots.find((s) => s.id === x.e.to);
        x.sc = slot ? g.c + slot.y + slot.h / 2 : ctr(n.id) + (i - (outs.length - 1) / 2) * pitch(n.id, outs.length);
      });
      ins.forEach((x, i) => { x.tc = tr.route === 'rail' ? ctr(n.id) : ctr(n.id) + (i - (ins.length - 1) / 2) * pitch(n.id, ins.length); });
    });
    // RULE: one link out, one link in, and the centres nearly agree: make the line straight.
    E.forEach((x) => {
      if (x.side) return;
      const so = E.filter((y) => y.e.from === x.e.from && !y.side).length, ti = E.filter((y) => y.e.to === x.e.to && !y.side).length;
      const reach = Math.min(cs(x.e.from), cs(x.e.to)) / 2 - 10;
      if (so === 1 && ti === 1 && Math.abs(x.sc - x.tc) <= reach) {
        const mid = Math.abs(x.sc - ctr(x.e.to)) <= cs(x.e.to) / 2 - 10 ? x.sc : x.tc;
        x.sc = x.tc = mid;
      }
    });
    // channels per gutter, brute-forced for the fewest crossings (small graphs only)
    for (let r = 0; r < R - 1; r++) {
      const g = gut[r];
      const es = E.filter((x) => !x.side && rank[x.e.to] === r + 1 && Math.abs(x.sc - x.tc) > 0.5);
      const keyOf = (x) => (tr.route === 'rail' ? x.e.to : x.e.key);
      const keys = [...new Set(es.map(keyOf))];
      const cross = (order) => {
        const ix = {}; order.forEach((k, i) => (ix[k] = i));
        let c = 0;
        for (const a of es) for (const b of es) {
          if (a === b || keyOf(a) === keyOf(b)) continue;
          const lo = Math.min(a.sc, a.tc), hi = Math.max(a.sc, a.tc);
          if (ix[keyOf(a)] < ix[keyOf(b)] && b.sc > lo && b.sc < hi) c++;
          if (ix[keyOf(a)] > ix[keyOf(b)] && b.tc > lo && b.tc < hi) c++;
        }
        return c;
      };
      let best = keys, bestC = Infinity;
      const perm = (arr, k) => {
        if (k === arr.length) { const c = cross(arr); if (c < bestC) { bestC = c; best = arr.slice(); } return; }
        for (let i = k; i < arr.length; i++) { [arr[k], arr[i]] = [arr[i], arr[k]]; perm(arr, k + 1); [arr[k], arr[i]] = [arr[i], arr[k]]; }
      };
      if (keys.length <= 7) perm(keys.slice(), 0);
      const band = (keys.length - 1) * D.CH, start = (g.m0 + g.m1) / 2 - band / 2;
      es.forEach((x) => (x.ch = start + best.indexOf(keyOf(x)) * D.CH));
      g.crossings = bestC === Infinity ? 0 : bestC;
    }
    const maxC = Math.max(...live.map((n) => N[n.id].c + cs(n.id)));
    let lane = 0;
    E.forEach((x) => {
      const u = N[x.e.from], v = N[x.e.to];
      if (x.side) {
        // RULE: a link that skips ranks through occupied space leaves and enters by the side and runs in an outer lane.
        // It travels through the gutters next to its two ends, never across a rank, so it cannot pass through a node.
        const k = lane++, lc = maxC + 28 + 12 * k;
        const a = rank[x.e.from], b = rank[x.e.to], fwd = b > a;
        const gOut = fwd ? gut[a] : gut[a - 1] || gut[a], gIn = fwd ? gut[b - 1] : gut[b] || gut[b - 1];
        // An end with nothing between it and the lane leaves or enters by its side. An end with neighbours in the way uses the gutter beside it.
        const clear = (id) => !live.some((n) => n.id !== id && rank[n.id] === rank[id] && N[n.id].c > N[id].c);
        const um0 = u.m + ms(x.e.from) / 2, vm0 = v.m + ms(x.e.to) / 2;
        const port = (g, id) => g.c + cs(id) - 12 - (k % 3) * 6;
        const go = gOut ? (gOut === gut[a] ? gOut.m0 + 12 + (k % 3) * 4 : gOut.m1 - 12 - (k % 3) * 4) : 0, gi = gIn ? (gIn === gut[b] ? gIn.m0 + 12 + (k % 3) * 4 : gIn.m1 - 12 - (k % 3) * 4) : 0;
        const head = clear(x.e.from) || !gOut ? [[um0, u.c + cs(x.e.from)], [um0, lc]] : [[go > u.m ? u.m + ms(x.e.from) : u.m, port(u, x.e.from)], [go, port(u, x.e.from)], [go, lc]];
        const tail = clear(x.e.to) || !gIn ? [[vm0, lc], [vm0, v.c + cs(x.e.to)]] : [[gi, lc], [gi, port(v, x.e.to)], [gi > v.m ? v.m + ms(x.e.to) : v.m, port(v, x.e.to)]];
        x.pts = head.concat(tail);
        return;
      }
      const sm = u.m + ms(x.e.from), tm = v.m;
      if (Math.abs(x.sc - x.tc) <= 0.5) x.pts = [[sm, x.sc], [tm, x.tc]];
      else if (tr.route === 'curve' && !x.long) x.pts = [[sm, x.sc], [tm, x.tc]], (x.curve = true);
      else x.pts = [[sm, x.sc], [x.ch, x.sc], [x.ch, x.tc], [tm, x.tc]];
    });

    // 4. to x/y
    const XY = ([mm, cc]) => (LR ? [mm, cc] : [cc, mm]);
    live.forEach((n) => { const g = N[n.id]; [g.x, g.y] = XY([g.m, g.c]); });
    E.forEach((x) => {
      let pts = x.pts.map(XY);
      if (x.curve) {
        const [a, b] = pts, out = [], k = LR ? [(b[0] - a[0]) / 2, 0] : [0, (b[1] - a[1]) / 2];
        for (let i = 0; i <= 28; i++) {
          const t = i / 28, u = 1 - t;
          out.push([u * u * u * a[0] + 3 * u * u * t * (a[0] + k[0]) + 3 * u * t * t * (b[0] - k[0]) + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * (a[1] + k[1]) + 3 * u * t * t * (b[1] - k[1]) + t * t * t * b[1]]);
        }
        pts = out;
      }
      x.pts = pts;
    });
    const groups = [];
    for (let r = 0; r < R; r++) {
      const g = grpOf(r); if (!g) continue;
      const ns = ranks[r].map((n) => N[n.id]);
      const x0 = Math.min(...ns.map((b) => b.x)) - D.inset, y0 = Math.min(...ns.map((b) => b.y)) - D.inset - D.head;
      const x1 = Math.max(...ns.map((b) => b.x + b.w)) + D.inset, y1 = Math.max(...ns.map((b) => b.y + b.h)) + D.inset;
      groups.push({ id: g.id, title: g.title, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
    M.groups.filter((g) => !wholeIds.has(g.id)).forEach((g) => {
      const ns = g.members.filter((id) => N[id] && rank[id] >= 0).map((id) => N[id]); if (!ns.length) return;
      const x0 = Math.min(...ns.map((b) => b.x)) - D.inset, y0 = Math.min(...ns.map((b) => b.y)) - D.inset - D.head;
      const x1 = Math.max(...ns.map((b) => b.x + b.w)) + D.inset, y1 = Math.max(...ns.map((b) => b.y + b.h)) + D.inset;
      groups.push({ id: g.id, title: g.title, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    });
    // fold: leading rank sits above, full width, and feeds straight down
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const grow = (x, y) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); };
    const bounds = () => {
      minX = minY = Infinity; maxX = maxY = -Infinity;
      Object.values(N).forEach((g) => { if (g.x === undefined) return; grow(g.x, g.y); grow(g.x + g.w, g.y + g.h); });
      groups.forEach((g) => { grow(g.x, g.y); grow(g.x + g.w, g.y + g.h); });
      E.forEach((x) => x.pts.forEach((p) => grow(p[0], p[1])));
    };
    bounds();
    if (folded.length) {
      // RULE: leading single-node ranks stack above the rest at full width. One feeding a single node drops straight down; one feeding several peers runs a rail down the left of that column and enters each from the side.
      const gapF = 44, railW = foldRail ? 16 : 0, x0 = minX - railW, wF = maxX - x0;
      let top = minY;
      folded.forEach((n, fi) => {
        const b = buildNode(n, M, D, wF - 2 * D.pad);
        const gap = fi === 0 ? gapF : 28;
        N[n.id] = { n, b, w: wF, h: b.h, x: x0, y: top - gap - b.h };
        if (n.rows) N[n.id].rowSlots = n.rows.map((id, i) => ({ id, y: b.rowsTop + i * b.rowH, h: b.rowH }));
        const outs = M.edges.filter((e) => e.from === n.id);
        outs.forEach((e) => {
          const v = N[e.to];
          if (fi > 0 || outs.length === 1 || !foldRail) { const cx = fi > 0 ? x0 + wF / 2 : v.x + v.w / 2; E.push({ e, pts: [[cx, top - gap], [cx, v.y]], folded: true }); }
          else E.push({ e, pts: [[x0 + 6, top - gap], [x0 + 6, v.y + v.h / 2], [v.x, v.y + v.h / 2]], folded: true });
        });
        top = N[n.id].y;
      });
      bounds();
    }
    // graph edge labels sit on the first segment
    E.forEach((x) => {
      if (!x.e.label) return;
      const lw = tw(x.e.label, TY.lbl, false);
      // RULE: when a part has several labelled links out, each label sits at the far end of its link, beside the part it reaches, so the labels cannot pile up at the source.
      if (M.edges.filter((e) => e.from === x.e.from && e.label).length > 1 && !x.curve) { const q = x.pts[x.pts.length - 1], p = x.pts[x.pts.length - 2], len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = Math.min(len / 2, 24); x.labelAt = { x: q[0] - (q[0] - p[0]) / len * d, y: q[1] - (q[1] - p[1]) / len * d, w: lw }; return; }
      let a = x.pts[0], b = x.pts[1];
      // RULE: a link label sits on the first segment, or on the longest one when the first cannot hold it.
      if (x.side && Math.hypot(b[0] - a[0], b[1] - a[1]) < lw + 20 && !x.curve) { let best = 0; for (let i = 1; i < x.pts.length; i++) { const l = Math.hypot(x.pts[i][0] - x.pts[i - 1][0], x.pts[i][1] - x.pts[i - 1][1]); if (l > best) { best = l; a = x.pts[i - 1]; b = x.pts[i]; } } if (best >= lw + 20) { x.labelAt = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: lw }; return; } a = x.pts[0]; b = x.pts[1]; }
      const horiz = Math.abs(a[1] - b[1]) < 0.5;
      const d = Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, horiz ? lw / 2 + 10 : 16);
      const ux = (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), uy = (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
      x.labelAt = { x: a[0] + ux * d, y: a[1] + uy * d, w: lw };
    });
    const pad = 2, ox = pad - minX, oy = pad - minY;
    Object.values(N).forEach((g) => { g.x += ox; g.y += oy; });
    groups.forEach((g) => { g.x += ox; g.y += oy; });
    E.forEach((x) => { x.pts = x.pts.map((p) => [p[0] + ox, p[1] + oy]); if (x.labelAt) { x.labelAt.x += ox; x.labelAt.y += oy; } });
    const crossings = gut.reduce((a, g) => a + (g.crossings || 0), 0);
    return { w: Math.ceil(maxX - minX + 2 * pad), h: Math.ceil(maxY - minY + 2 * pad), N, E, groups, D, tr, LR, crossings, treat: opt.treat || 'A' };
  }

  /* ───────────────────────── polyline helpers ───────────────────────── */

  const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; };
  function pointAt(pts, d) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy);
      if (acc + l >= d || i === pts.length - 1) { const t = l ? Math.min(1, Math.max(0, (d - acc) / l)) : 0; return { x: pts[i - 1][0] + dx * t, y: pts[i - 1][1] + dy * t, dx: dx / (l || 1), dy: dy / (l || 1), i }; }
      acc += l;
    }
  }
  function subPath(pts, d) { const p = pointAt(pts, d); return pts.slice(0, p.i).concat([[p.x, p.y]]); }
  function pathD(pts, curve) {
    if (curve || pts.length < 3) return 'M' + pts.map((p) => r1(p[0]) + ' ' + r1(p[1])).join('L');
    let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      const r = Math.min(6, l1 / 2, l2 / 2);
      const p1 = [b[0] - ((b[0] - a[0]) / l1) * r, b[1] - ((b[1] - a[1]) / l1) * r], p2 = [b[0] + ((c[0] - b[0]) / l2) * r, b[1] + ((c[1] - b[1]) / l2) * r];
      d += `L${r1(p1[0])} ${r1(p1[1])}Q${r1(b[0])} ${r1(b[1])} ${r1(p2[0])} ${r1(p2[1])}`;
    }
    const z = pts[pts.length - 1];
    return d + `L${r1(z[0])} ${r1(z[1])}`;
  }

  /* ───────────────────────── glyphs ───────────────────────── */

  const G = {
    worker: '<path class="g-back" d="M5.5 2.5h8v8.5h-8z"/><path class="g-front" d="M2.5 5.5h8v8h-8z"/>',
    client: '<path d="M2 3.5h12v9H2zM2 6.5h12"/>',
    host: '<path d="M2.5 3h11v4.5h-11zM2.5 8.5h11V13h-11z"/><path class="g-dot" d="M5 5.25h.01M5 10.75h.01"/>',
    gateway: '<path d="M2 8h4.5M6.5 8l3.5-4h4M6.5 8l3.5 4h4M6.5 8H14"/>',
    external: '<path d="M6.5 3H3v10h10V9.5M9.5 3H13v3.5M13 3L7.5 8.5"/>',
    queue: '<path d="M2 4.5h3.2v7H2zM6.4 4.5h3.2v7H6.4zM10.8 4.5H14v7h-3.2z"/>',
    store: '<path d="M3 4.5c0-1.1 2.2-2 5-2s5 .9 5 2v7c0 1.1-2.2 2-5 2s-5-.9-5-2zM3 4.5c0 1.1 2.2 2 5 2s5-.9 5-2"/>',
    decision: '<path d="M8 2l6 6-6 6-6-6z"/>',
    lockClosed: '<path class="g-fill" d="M4 7.5h8v6H4z"/><path d="M5.5 7.5V5.6a2.5 2.5 0 0 1 5 0v1.9"/>',
    lockOpen: '<path d="M4 7.5h8v6H4z"/><path d="M5.5 7.5V5.2a2.5 2.5 0 0 1 4.7-1.2"/>',
    idle: '<circle cx="7" cy="7" r="4.25"/>',
    running: '<circle class="g-fill" cx="7" cy="7" r="4.25"/>',
    waiting: '<path class="g-fill g-nostroke" d="M3.5 3h2.6v8H3.5zM7.9 3h2.6v8H7.9z"/>',
    done: '<path d="M2.8 7.6l2.9 2.9 5.6-6.6"/>',
    failed: '<circle cx="7" cy="7" r="5.5"/><path d="M4.9 4.9l4.2 4.2M9.1 4.9l-4.2 4.2"/>',
  };
  const glyph = (name, x, y, cls) => `<g class="rg ${cls || ''} rg--${name}" transform="translate(${r1(x)} ${r1(y)})">${G[name]}</g>`;

  /* ───────────────────────── SVG ───────────────────────── */

  function text(cls, x, y, str, t, opts) {
    const code = opts && opts.sans ? false : opts && opts.code !== undefined ? opts.code : isCode(str);
    const size = code ? t.s - 1 : t.s;
    return `<text class="${cls}${code ? ' is-code' : ''}" x="${r1(x)}" y="${r1(y + t.lh / 2 + size * 0.35)}" font-size="${size}" font-weight="${t.w}"${opts && opts.anchor ? ` text-anchor="${opts.anchor}"` : ''}>${esc(str)}</text>`;
  }

  function renderNode(g, M, snap, L) {
    const n = g.n, P = L.D.pad, B = L.treat === 'B';
    const st = snap && n.hasStatus ? snap[n.id] : null;
    const state = st ? st.state : null;
    let s = `<g class="rn kind-${n.kind || n.shape}${state ? ' is-' + state : ''}${n.change ? ' chg-' + n.change : ''}${B ? ' rn--row' : ''}${g.rowSlots ? ' has-rows' : ''}" data-id="${n.id}" transform="translate(${r1(g.x)} ${r1(g.y)})">`;
    const w = g.w, h = g.h;
    if (B && n.shape !== 'decision') {
      s += `<rect class="rn-hit" width="${w}" height="${h}" rx="6"/>`;
    } else if (n.shape === 'decision') s += `<path class="rn-face" d="M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z"/>`;
    else if (n.shape === 'store') s += `<path class="rn-face" d="M0 7A${w / 2} 7 0 0 1 ${w} 7V${h - 6}Q${w} ${h} ${w - 6} ${h}H6Q0 ${h} 0 ${h - 6}Z"/><ellipse class="rn-lid" cx="${w / 2}" cy="7" rx="${w / 2}" ry="7"/>`;
    else s += `<rect class="rn-face" width="${w}" height="${h}" rx="2"/>`;
    for (const p of g.b.parts) {
      if (p.t === 'name') s += p.mid ? text('rt-name', p.x, p.y, p.text, TY.name, { anchor: 'middle', code: p.code }) : text('rt-name', P + p.x, p.y, p.text, TY.name, { code: p.code });
      else if (p.t === 'sub') s += text('rt-sub', P + p.x, p.y, p.text, TY.sub, { code: p.code });
      else if (p.t === 'handle') { const hw = tw(p.text, TY.sub, true) + 14; s += `<rect class="rn-handle" x="${P}" y="${p.y}" width="${hw}" height="20" rx="4"/>` + text('rt-handle', P + 7, p.y, p.text, { s: TY.sub.s, lh: 20, w: 400 }, { code: true }); }
      else if (p.t === 'change') { const cw = tw(p.text, TY.stat, false) + 16; s += `<rect class="rn-chg rn-chg--${p.kind}" x="${P}" y="${p.y}" width="${cw}" height="22" rx="2"/>` + text('rt-chg rt-chg--' + p.kind, P + 8, p.y, p.text, { s: TY.stat.s, lh: 22, w: 600 }, { sans: true }); }
      else if (p.t === 'glyph') { if (!g.b.hideGlyph) s += glyph(p.g, p.right ? w - P - 16 : P, p.y, 'rg-role'); }
      else if (p.t === 'status' && st) {
        s += glyph(st.state, P, p.y + 2, 'rg-state') + text('rt-state', P + 20, p.y, STATE_WORD[st.state], TY.stat, { sans: true });
      } else if (p.t === 'detail' && st && st.detail) {
        wrap(st.detail, TY.det, w - 2 * P - p.x).forEach((l, i) => (s += text('rt-detail', P + p.x, p.y + i * TY.det.lh, l, TY.det, { code: isCode(st.detail) })));
      } else if (p.t === 'owner') {
        const owner = snap && snap[n.id].owner;
        const label = owner ? 'Held by ' + M.byId[owner].title : 'Free';
        s += glyph(owner ? 'lockClosed' : 'lockOpen', P, p.y + 7, owner ? 'rg-lock is-held' : 'rg-lock');
        wrap(label, TY.det, w - 2 * P - 22).forEach((l, i) => (s += text(owner ? 'rt-owner is-held' : 'rt-owner', P + 22, p.y + 6 + i * TY.det.lh, l, TY.det, { sans: true })));
      }
    }
    const open = (M.asks || []).filter((k) => k.id === n.id && !k.answer).map((k) => k.key).join(' ');
    if (open) { const aw = tw(open, { s: 12, w: 600 }, false) + 16; s += `<rect class="rn-ask" x="${w - aw + 6}" y="-11" width="${aw}" height="22" rx="2"/>` + text('rt-ask', w - aw / 2 + 6, -11, open, { s: 12, lh: 22, w: 600 }, { sans: true, anchor: 'middle' }); }
    if (g.rowSlots) {
      const two = L.D.compact;
      g.rowSlots.forEach((slot, i) => {
        const rs = snap ? snap[slot.id] : { state: 'idle' }, name = M.byId[slot.id].title;
        const y = slot.y, cy = y + slot.h / 2;
        s += `<g class="rrow is-${rs.state}"><rect class="rrow-bg" x="4" y="${r1(y)}" width="${w - 8}" height="${slot.h}" rx="2"/>`;
        if (two) s += glyph(rs.state, P, cy - 16, 'rg-state') + text('rt-rowname', P + 20, cy - 18, name, TY.det) + text('rt-state', P + 20, cy, STATE_WORD[rs.state], TY.stat, { sans: true });
        else s += glyph(rs.state, P, cy - 7, 'rg-state') + text('rt-rowname', P + 20, cy - 9, name, TY.det) + text('rt-state', w - P, cy - 9, STATE_WORD[rs.state], TY.stat, { sans: true, anchor: 'end' });
        s += '</g>';
      });
      if (g.b.footY !== null && g.b.footY !== undefined) {
        const fy = g.h - P - 30;
        s += `<rect class="rn-inset" x="${P - 4}" y="${fy}" width="${w - 2 * P + 8}" height="30" rx="2"/>`;
        if (st) s += glyph(st.state, P + 4, fy + 8, 'rg-state') + text('rt-insetText', P + 24, fy + 6, st.detail || STATE_WORD[st.state], TY.stat, { sans: true });
      }
    }
    return s + '</g>';
  }

  function arrow(p, cls) { // p: {x,y,dx,dy} tip and direction
    const a = Math.atan2(p.dy, p.dx) * 180 / Math.PI;
    return `<path class="ra ${cls || ''}" d="M0 0L-8 -3.6V3.6Z" transform="translate(${r1(p.x)} ${r1(p.y)}) rotate(${r1(a)})"/>`;
  }
  const endOf = (pts, rev) => { const q = rev ? pts.slice().reverse() : pts; const a = q[q.length - 2], b = q[q.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: b[0], y: b[1], dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l }; };

  function render(L, M, frame, opt) {
    opt = opt || {};
    const snap = frame ? frame.snap : null;
    // RULE: a plain graph with no thick links gets a main path anyway: the longest route from the first part nothing points at, first-written link winning a tie.
    // It gives an unannotated diagram one heavy line and a quiet remainder. A dotted link stays dotted. A story never gets it: there a heavy line means "held".
    if (!M.steps.length && !M.spineDone) { M.spineDone = true; if (!M.edges.some((e) => e.heavy) && M.edges.length > 1) {
      const memo = {}, depth = (id) => { if (memo[id] !== undefined) return memo[id]; memo[id] = 0; const out = M.edges.filter((e) => e.from === id && !e.back); return (memo[id] = out.length ? 1 + Math.max(...out.map((e) => depth(e.to))) : 0); };
      let at = (M.nodes.find((n) => !M.edges.some((e) => e.to === n.id)) || {}).id;
      for (let i = 0; at && i < M.nodes.length; i++) { const out = M.edges.filter((e) => e.from === at && !e.back); if (!out.length) break; const e = out.reduce((best, x) => (depth(x.to) > depth(best.to) ? x : best)); if (!e.dotted) e.heavy = true; at = e.to; } } }
    const byKey = {}; L.E.forEach((x) => (byKey[x.e.key] = x));
    const landed = {}, flying = {};
    if (frame) { frame.landed.forEach((s) => (landed[s.key] = s)); frame.flights.forEach((s) => (flying[s.key] = s)); }
    let base = '', over = '', marks = '', calls = '';
    L.E.forEach((x) => {
      const e = x.e, ld = landed[e.key], fl = flying[e.key];
      const held = snap && ((snap[e.to].owner === e.from) || (snap[e.from].owner === e.to));
      const d = pathD(x.pts, x.curve);
      const tone = (s) => (s.tone === 'blocked' ? ' is-blocked' : s.tone === 'attention' ? ' is-attn' : '');
      if (!(ld && !fl && ld.tone === 'blocked')) base += `<path class="re${e.change ? ' re--' + e.change : ''}${e.dotted ? ' re--dotted' : ''}${e.heavy ? ' re--main' : ''}${held ? ' is-held' : ''}" d="${d}"/><circle class="rport${e.heavy || held ? ' is-main' : ''}" cx="${r1(x.pts[0].x !== undefined ? x.pts[0].x : x.pts[0][0])}" cy="${r1(x.pts[0].y !== undefined ? x.pts[0].y : x.pts[0][1])}" r="${e.heavy || held ? 3 : 2.25}"/>`;
      const act = ld || fl;
      const rev = act ? act.rev : false;
      const tip = endOf(x.pts, rev);
      if (ld && !fl) {
        const q = rev ? x.pts.slice().reverse() : x.pts;
        if (ld.tone === 'blocked') {
          // RULE: a refusal stops 12 px short of the port, or just outside the group box when the receiver is inside a group, so the bar never sits on the group's name.
          const tp = q[q.length - 1], pv = q[q.length - 2], gbx = L.groups.find((g) => tp[0] >= g.x && tp[0] <= g.x + g.w && tp[1] >= g.y && tp[1] <= g.y + g.h && !(pv[0] >= g.x && pv[0] <= g.x + g.w && pv[1] >= g.y && pv[1] <= g.y + g.h));
          const inside = gbx ? (Math.abs(tp[0] - pv[0]) < 0.5 ? (tp[1] > pv[1] ? tp[1] - gbx.y : gbx.y + gbx.h - tp[1]) : (tp[0] > pv[0] ? tp[0] - gbx.x : gbx.x + gbx.w - tp[0])) : 0;
          const stop = plen(q) - Math.max(12, inside + 6), sp = pointAt(q, stop);
          over += `<path class="re-on is-blocked${e.dotted ? ' re--dotted' : ''}" d="${pathD(subPath(q, stop), x.curve)}"/>`;
          marks += `<path class="rstop" d="M${r1(sp.x - sp.dy * 7)} ${r1(sp.y + sp.dx * 7)}L${r1(sp.x + sp.dy * 7)} ${r1(sp.y - sp.dx * 7)}"/>`;
        } else {
          over += `<path class="re-on${tone(ld)}${e.dotted ? ' re--dotted' : ''}" d="${d}"/>`;
          marks += arrow(tip, 'is-on' + tone(ld));
        }
      } else if (fl) {
        const q = rev ? x.pts.slice().reverse() : x.pts, len = plen(q), pt = pointAt(q, len * fl.p);
        over += `<path class="re-on${(fl.tone === 'blocked' ? '' : tone(fl))}${e.dotted ? ' re--dotted' : ''}" d="${pathD(subPath(q, len * fl.p), x.curve)}"/>`;
        marks += `<circle class="rsrc${(fl.tone === 'blocked' ? '' : tone(fl))}" cx="${r1(q[0][0])}" cy="${r1(q[0][1])}" r="3.5"/>`;
        marks += `<circle class="rpk${(fl.tone === 'blocked' ? '' : tone(fl))}" cx="${r1(pt.x)}" cy="${r1(pt.y)}" r="${fl.tone === 'attention' ? 4 : 3.5}"/>`;
        marks += arrow(tip, 'is-pending');
      } else marks += arrow(tip, held ? 'is-held' : '');
      if (x.labelAt) calls += `<rect class="rl-bg" x="${r1(x.labelAt.x - x.labelAt.w / 2 - 4)}" y="${r1(x.labelAt.y - 9)}" width="${r1(x.labelAt.w + 8)}" height="18"/>` + text('rl rl--path', x.labelAt.x, x.labelAt.y - 8, e.label, TY.lbl, { anchor: 'middle', sans: true });
    });
    // message callouts. RULE: one callout per message near the receiving port; identical messages
    // fanning out of or into one node share a single callout with a count.
    if (frame) {
      const sends = frame.landed.filter((s) => landed[s.key] === s).concat(frame.flights);
      const used = new Set();
      const inFlight = (s) => frame.flights.includes(s);
      const toneOf = (s) => (s.tone === 'blocked' && inFlight(s) ? null : s.tone); // RULE: in flight, a transfer that will be refused looks like any other attempt
      // RULE: a refused transfer carries no label while it travels. Its label is the refusal reason, which the reader learns on arrival.
      const txtOf = (s) => (toneOf(s) === 'blocked' ? 'Blocked' + (s.label ? ': ' + s.label : '') : s.tone === 'blocked' ? null : s.label);
      sends.forEach((s) => {
        if (used.has(s) || !txtOf(s)) return;
        let grp = sends.filter((o) => !used.has(o) && txtOf(o) === txtOf(s) && o.phase === s.phase && o.tone === s.tone && o.to === s.to);
        let at = 'to';
        if (grp.length < 2) { grp = sends.filter((o) => !used.has(o) && txtOf(o) === txtOf(s) && o.phase === s.phase && o.tone === s.tone && o.from === s.from); at = 'from'; }
        if (grp.length < 2) { grp = [s]; at = 'to'; }
        grp.forEach((o) => used.add(o));
        const mid = grp.slice().sort((a, b) => { const pa = byKey[a.key].pts, pb = byKey[b.key].pts; const ea = (at === 'to') !== a.rev ? pa[pa.length - 1] : pa[0], eb = (at === 'to') !== b.rev ? pb[pb.length - 1] : pb[0]; return ea[1] - eb[1] || ea[0] - eb[0]; })[Math.floor((grp.length - 1) / 2)];
        const x = byKey[mid.key];
        // walk from the anchor end along the route
        const fromEnd = (at === 'to') !== mid.rev; // true: anchor at edge's dst end
        const q = fromEnd ? x.pts.slice().reverse() : x.pts;
        let label = txtOf(s) + (grp.length > 1 ? ' ×' + grp.length : '');
        let lw = tw(label, TY.lbl, false) + (toneOf(s) ? 16 : 0);
        const seg = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]);
        const horiz = Math.abs(q[1][1] - q[0][1]) < 0.5 && !x.curve;
        const vert = Math.abs(q[1][0] - q[0][0]) < 0.5 && !x.curve;
        let cx, cy;
        const hits = (cxx, cyy) => L.E.filter((o) => o !== x).some((o) => o.pts.some((p, i) => i && Math.max(Math.min(p[0], o.pts[i - 1][0]), cxx - lw / 2 - 6) <= Math.min(Math.max(p[0], o.pts[i - 1][0]), cxx + lw / 2 + 6) && Math.max(Math.min(p[1], o.pts[i - 1][1]), cyy - 10) <= Math.min(Math.max(p[1], o.pts[i - 1][1]), cyy + 10)));
        const onNode = (cxx, cyy) => Object.values(L.N).some((g) => cxx + lw / 2 + 5 > g.x && cxx - lw / 2 - 5 < g.x + g.w && cyy + 9 > g.y && cyy - 9 < g.y + g.h);
        if (horiz && seg >= lw + 22) { const dir = Math.sign(q[1][0] - q[0][0]); cx = q[0][0] + dir * (lw / 2 + (toneOf(s) === 'blocked' && at === 'to' ? 24 : 14)); cy = q[0][1]; }
        else if (horiz) {
          // RULE: a message label is never dropped. When the stub at the port is too short, it moves to the nearest straight run that holds it, and failing that sits above the stub.
          let k = -1;
          for (let i = 1; i < q.length - 1 && k < 0; i++) if (Math.abs(q[i + 1][1] - q[i][1]) < 0.5 && Math.abs(q[i + 1][0] - q[i][0]) >= lw + 20) k = i;
          if (k >= 0) { cx = (q[k][0] + q[k + 1][0]) / 2; cy = q[k][1]; }
          else {
            // candidates in order: above the stub, below it, then beside each later vertical run. The first that covers no node and no other route wins.
            const dir = Math.sign(q[1][0] - q[0][0]);
            const build = () => { const cand = [[q[0][0] + dir * (lw / 2 + 8), q[0][1] - 14], [q[0][0] + dir * (lw / 2 + 8), q[0][1] + 14]];
              for (let i = 1; i < q.length - 1; i++) if (Math.abs(q[i + 1][0] - q[i][0]) < 0.5) { const y0 = Math.min(q[i][1], q[i + 1][1]), y1 = Math.max(q[i][1], q[i + 1][1]); for (let my = y0; my <= y1; my += 3) cand.push([q[i][0] + lw / 2 + 12, my], [q[i][0] - lw / 2 - 12, my]); }
              return cand; };
            let cand = build(), ok = cand.find((c) => !onNode(c[0], c[1]) && !hits(c[0], c[1]));
            // RULE: if the full refusal label has no free place, the drawing shows the word Blocked alone and the reason stays in the hop list.
            if (!ok && toneOf(s) === 'blocked' && s.label) { label = 'Blocked'; lw = tw(label, TY.lbl, false) + 16; cand = build(); ok = cand.find((c) => !onNode(c[0], c[1]) && !hits(c[0], c[1])); }
            ok = ok || cand.find((c) => !onNode(c[0], c[1])) || cand[0];
            cx = ok[0]; cy = ok[1];
          }
        }
        else if (vert) {
          const dir = Math.sign(q[1][1] - q[0][1]);
          const box = L.N[at === 'to' ? mid.to : mid.from];
          const left = box && q[0][0] < box.x + box.w / 2 - 1; // RULE: beside a vertical line, label on the outer side of the port
          cy = q[0][1] + dir * Math.min(seg / 2, toneOf(s) === 'blocked' ? 26 : 18);
          const sideX = (sgn) => q[0][0] + sgn * (lw / 2 + 12);
          // RULE: a label never sits on another route. Of the two sides of a vertical run, it takes the one no other route crosses.
          const pref = left ? -1 : 1;
          cx = sideX(!hits(sideX(pref), cy) || hits(sideX(-pref), cy) ? pref : -pref);
          // RULE: a label beside a port inside a group clears the group's title and sits just outside the box.
          const gb = dir < 0 && L.groups.find((g) => q[0][0] > g.x && q[0][0] < g.x + g.w && q[0][1] > g.y && q[0][1] < g.y + g.h);
          if (gb && cy > gb.y - 11 && q[0][1] - seg <= gb.y - 20) { cy = gb.y - 11; cx = sideX(!hits(sideX(pref), cy) || hits(sideX(-pref), cy) ? pref : -pref); }
        }
        else { const p = pointAt(q, Math.min(plen(q) * 0.3, lw / 2 + 26)); cx = p.x; cy = p.y; }
        cx = Math.max(lw / 2 + 6, Math.min(L.w - lw / 2 - 6, cx)); // RULE: a label stays inside the drawing
        const cls = toneOf(s) === 'blocked' ? ' is-blocked' : s.tone === 'attention' ? ' is-attn' : '';
        calls += `<g class="rcall${cls}"><rect class="rl-bg" x="${r1(cx - lw / 2 - 5)}" y="${r1(cy - 9)}" width="${r1(lw + 10)}" height="18" rx="3"/>`;
        let tx = cx;
        if (toneOf(s)) { calls += s.tone === 'attention' ? `<path class="rflag" d="M${r1(cx - lw / 2)} ${r1(cy + 6)}v-11h7l-2 2.6 2 2.6h-7"/>` : `<circle class="rflag" cx="${r1(cx - lw / 2 + 5)}" cy="${r1(cy)}" r="4.75"/><path class="rflag" d="M${r1(cx - lw / 2 + 1.7)} ${r1(cy + 3.3)}l6.6 -6.6"/>`; tx = cx + 8; }
        calls += text('rl rl--msg', tx, cy - 8, label, TY.lbl, { anchor: 'middle', sans: true }) + '</g>';
      });
    }
    let s = `<svg class="relay-svg treat-${L.treat}" xmlns="http://www.w3.org/2000/svg" width="${L.w}" height="${L.h}" viewBox="0 0 ${L.w} ${L.h}" role="img" aria-label="${esc(opt.label || 'Diagram')}"><defs><pattern id="relay-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="rh-bg" width="6" height="6"/><rect class="rh-ln" width="1" height="6"/></pattern></defs>`;
    let titles = '';
    L.groups.forEach((g) => {
      if (L.treat === 'B') s += `` + text('rt-group', g.x, g.y + 2, g.title, TY.grp, { sans: true });
      else { s += `<rect class="rgrp" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}"/>`; titles += text('rt-group rt-group--halo', g.x + L.D.inset, g.y + (L.D.head + L.D.inset - 20) / 2 + 2, g.title, TY.grp, { sans: true }); }
    });
    s += `<g class="r-edges">${base}${over}</g>${titles}<g class="r-nodes">`;
    Object.values(L.N).forEach((g) => (s += renderNode(g, M, snap, L)));
    s += `</g><g class="r-calls">${calls}</g><g class="r-marks">${marks}</g></svg>`;
    return s;
  }

  window.RelayCore = { parse, frameAt, settledTime, layout, render, tw, TY, STATE_WORD, esc, SANS, MONO };
})();
