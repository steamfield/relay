/* Figure, caption, controls, step index and transcript around the mock drawing.
 * Design tooling only. See relay-mock.js. */
(function () {
  'use strict';
  const C = window.RelayCore, esc = C.esc;
  const cache = {};
  const model = (src) => cache[src] || (cache[src] = C.parse(src));
  const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const nw = (t) => `<span class="nw">${esc(t)}</span>`;

  function nowSummary(M, snap) {
    const T = (id) => M.byId[id].say, rows = [];
    const held = {};
    M.nodes.forEach((n) => { const o = snap[n.id].owner; if (o) (held[o] = held[o] || []).push(n.say); });
    Object.keys(held).forEach((o) => rows.push(['Holding', `<b>${nw(T(o))}</b> holds ${list(held[o].map(nw))}`]));
    const by = (state) => {
      const g = {};
      M.nodes.filter((n) => n.hasStatus && snap[n.id].state === state).forEach((n) => { const k = n.group ? M.groups.find((x) => x.id === n.group).title : ''; (g[k] = g[k] || []).push(n); });
      return g;
    };
    const w = by('waiting');
    Object.keys(w).forEach((k) => rows.push(['Waiting', `<b>${list(w[k].map((n) => nw(n.title)))}</b>${k ? ' in ' + nw(k) : ''}${w[k].length === 1 && snap[w[k][0].id].detail ? ' · ' + esc(snap[w[k][0].id].detail) : ''}`]));
    const f = by('failed');
    Object.keys(f).forEach((k) => rows.push(['Failed', `<b>${esc(list(f[k].map((n) => n.say)))}</b>${f[k].length === 1 && snap[f[k][0].id].detail ? ' · ' + esc(snap[f[k][0].id].detail) : ''}`]));
    const run = M.nodes.filter((n) => n.hasStatus && !n.rows && snap[n.id].state === 'running' && (Object.keys(w).length || Object.keys(f).length));
    if (run.length && run.length <= 4) rows.push(['Running', list(run.map((n) => nw(n.say)))]);
    return rows;
  }

  function hops(M, step, t) {
    const T = (id) => M.byId[id].say, out = [];
    step.phases.forEach((p) => {
      if (!p.sends.length) return;
      const status = t === null || t >= p.arrive ? 'done' : t >= p.depart ? 'flying' : 'later';
      const groups = [];
      p.sends.forEach((s) => { const g = groups.find((x) => x.from === s.from && x.label === s.label && x.tone === s.tone); g ? g.to.push(s.to) : groups.push({ from: s.from, to: [s.to], label: s.label, tone: s.tone }); });
      groups.forEach((g) => out.push({ n: p.index + 1, status, from: T(g.from), to: g.to.map(T), label: g.label, tone: g.tone }));
    });
    return out;
  }
  // ---- human-and-agent parts of the figure ----
  // RULE: the key lists only marks this drawing uses and only meanings the source states. Line style carries no timing meaning (Language.md), so the key never says a link waits or does not wait.
  const KEY = {
    box: ['<rect x="2" y="5" width="24" height="16" rx="3"/>', 'A box is one part of the system.'],
    store: ['<path d="M3 8a11 3 0 0 1 22 0v11q0 3-3 3H6q-3 0-3-3Z"/><path d="M3 8a11 3 0 0 0 22 0"/>', 'A drum is a place where information is kept.'],
    decision: ['<path d="M14 3l12 10-12 10L2 13Z"/>', 'A diamond is a question with more than one way out. The words on each arrow say which way.'],
    arrow: ['<path d="M2 13h20"/><path class="k-fill" d="M26 13l-6-3.5v7Z"/>', 'An arrow goes from the part that acts to the part it acts on. The words on it say what happens.'],
    group: ['<rect class="k-group" x="2" y="4" width="24" height="18" rx="4"/>', 'A shaded area holds parts that belong together.'],
    added: ['<rect class="k-added" x="2" y="5" width="24" height="16" rx="3"/>', 'A heavy blue outline or line marked New is proposed. It does not exist yet.'],
    changed: ['<rect class="k-changed" x="2" y="5" width="24" height="16" rx="3"/>', 'A heavy dark outline marked Changed is a part that would work differently.'],
    removed: ['<rect class="k-removed" x="2" y="5" width="24" height="16" rx="3"/>', 'A dotted, crossed-out part or a dotted faint line marked Removed would be taken away.'],
    ask: ['<rect class="k-ask" x="1" y="5" width="26" height="16" rx="8"/><text x="14" y="17" text-anchor="middle" font-size="9" font-weight="600">D1</text>', 'A dark tag such as D1 is a decision waiting for you. It sits on the part it is about and is listed under the picture.'],
  };
  function keyHtml(M) {
    const ch = (k) => M.nodes.some((n) => n.change === k) || M.edges.some((e) => e.change === k);
    const has = { box: M.nodes.some((n) => n.shape === 'rect' || n.shape === 'round'), store: M.nodes.some((n) => n.shape === 'store'), decision: M.nodes.some((n) => n.shape === 'decision'), arrow: M.edges.length > 0, group: M.groups.length > 0,
      added: ch('added'), changed: ch('changed'), removed: ch('removed'), ask: !!(M.asks && M.asks.some((k) => !k.answer)) };
    return `<div class="relay-key"><h4>How to read this picture</h4><ul>${Object.keys(KEY).filter((k) => has[k]).map((k) => `<li><svg viewBox="0 0 28 26" width="28" height="26" aria-hidden="true">${KEY[k][0]}</svg><span>${KEY[k][1]}</span></li>`).join('')}</ul></div>`;
  }
  const nm = (M, id) => M.byId[id].title;
  function asksHtml(M) {
    if (!M.asks || !M.asks.length) return '';
    return `<div class="relay-asks"><h4>Decisions</h4><ol>${M.asks.map((a) => `<li><span class="ask-n${a.answer ? ' is-done' : ''}">${esc(a.key)}</span><span><span class="ask-state">${a.answer ? 'Answered' + (a.by ? ' by ' + esc(a.by) : '') : 'Waiting for you'} · about <b>${esc(nm(M, a.id))}</b></span>${esc(a.q)}${a.answer ? `<span class="ask-ans">${esc(a.answer)}</span>` : `<span class="ask-opts">${a.opts.map((x, i) => `<span><b>${'ABCD'[i]}</b> ${esc(x)}</span>`).join('')}</span><span class="ask-reply">Reply with <code>${esc(a.key)}</code> and a letter, or your own answer.</span>`}</span></li>`).join('')}</ol></div>`;
  }
  function changesHtml(M) {
    const word = { added: 'New', removed: 'Removed', changed: 'Changed' };
    const rows = M.nodes.filter((n) => n.change).map((n) => [n.change, `<b>${esc(n.title)}</b>${n.why ? ' ' + esc(n.why) : ''}`])
      .concat(M.edges.filter((e) => e.change).map((e) => [e.change, `Link from <b>${esc(nm(M, e.from))}</b> to <b>${esc(nm(M, e.to))}</b>${e.label ? ' (“' + esc(e.label) + '”)' : ''}${e.why ? ' ' + esc(e.why) : ''}`]));
    if (!rows.length) return '';
    const order = { changed: 0, added: 1, removed: 2 }; rows.sort((a, b) => order[a[0]] - order[b[0]]);
    return `<div class="relay-changes"><h4>What this proposal changes</h4><ul>${rows.map((r) => `<li><span class="chg-pill chg-pill--${r[0]}">${word[r[0]]}</span><span>${r[1]}</span></li>`).join('')}</ul></div>`;
  }
  function factsHtml(M) {
    if (!M.facts) return '';
    const word = { confirmed: 'Confirmed', assumed: 'Assumed', open: 'Not decided' };
    return `<div class="relay-facts"><h4>What is settled and what is a guess</h4><ul>${M.facts.map((x) => `<li><span class="chg-pill fact--${x.status}">${word[x.status]}</span><span>${esc(x.text)}</span></li>`).join('')}</ul></div>`;
  }
  const extrasTop = (M, o) => (o.proposal ? changesHtml(M) : '');
  const extras = (M, o) => (o.proposal && M.steps.length ? changesHtml(M) : '') + asksHtml(M) + (o.facts ? factsHtml(M) : '') + (o.key ? keyHtml(M) : '');
  // The text form an agent reads and writes back against. It carries everything the picture and its lists carry: both names, the technical line, link verbs, every change with its reason, every decision with options and answers, and what is assumed.
  function outline(src) {
    const M = model(src); let s = '';
    const kind = (n) => n.kind || { rect: 'service', round: 'entry', store: 'store', decision: 'decision' }[n.shape];
    const chg = (x) => (x.change ? `  [${x.change}${x.why ? ': ' + x.why : ''}]` : '');
    s += 'PARTS\n' + M.nodes.map((n) => `  ${n.id}  ${kind(n)}  "${n.title}"${n.subtitle ? '  (' + n.subtitle + ')' : ''}${n.group ? '  in ' + M.groups.find((g) => g.id === n.group).title : ''}${chg(n)}${n.plainName || n.plain ? '\n      plain: ' + [n.plainName, n.plain].filter(Boolean).join(' / ') : ''}`).join('\n');
    s += '\nLINKS\n' + M.edges.map((e) => `  ${e.from} -> ${e.to}${e.label ? '  "' + e.label + '"' : ''}${chg(e)}`).join('\n');
    if (M.steps.length) s += '\nSCENARIO\n' + M.steps.map((st, i) => `  ${i + 1}. ${st.caption}\n` + st.phases.map((p) => p.sends.map((x) => `       ${x.from} -> ${x.to}${x.label ? '  "' + x.label + '"' : ''}${x.tone ? '  [' + x.tone + ']' : ''}`).join('\n')).filter(Boolean).join('\n')).join('\n') + (M.summary ? '\n  outcome: ' + M.summary : '');
    if (M.asks) s += '\nDECISIONS\n' + M.asks.map((a) => `  ${a.key}  about ${a.id}  ${a.answer ? 'ANSWERED' + (a.by ? ' by ' + a.by : '') + ': ' + a.answer : 'OPEN'}\n      ${a.q}` + (a.answer ? '' : a.opts.map((x, i) => `\n      ${'ABCD'[i]}: ${x}`).join(''))).join('\n');
    if (M.facts) s += '\nSTATEMENTS\n' + M.facts.map((x) => `  ${x.status}: ${x.text}`).join('\n');
    return s;
  }

  // Builds the source for a focused neighbourhood: the parts one step touches, the links among them, and the story so far restricted to those parts.
  function nearSource(M, stepId) {
    const step = M.steps.find((x) => x.id === stepId) || M.steps[0];
    const F = new Set(); step.phases.forEach((p) => { p.sends.forEach((x) => { F.add(x.from); F.add(x.to); }); p.writes.forEach((w) => { F.add(w.id); if (w.owner) F.add(w.owner); }); });
    // RULE: a part shown in the focus view keeps whoever holds it, so a held resource never reads as free.
    const own = {}; for (const st of M.steps) { st.phases.forEach((p) => p.writes.forEach((w) => { if (w.type === 'owner') own[w.id] = w.owner; })); if (st === step) break; }
    [...F].forEach((id) => { if (own[id]) F.add(own[id]); });
    const q = (t) => '"' + String(t).replace(/"/g, '\\"') + '"';
    const def = (n) => n.id + (n.shape === 'store' ? `[(${n.title})]` : n.shape === 'decision' ? `{${n.title}}` : n.shape === 'round' ? `(${n.title})` : `[${n.title}]`);
    let out = 'flowchart ' + M.dir + '\n';
    M.nodes.filter((n) => F.has(n.id)).forEach((n) => (out += '  ' + def(n) + '\n'));
    M.edges.filter((e) => F.has(e.from) && F.has(e.to)).forEach((e) => (out += `  ${e.from} ${e.dotted ? '-.->' : '-->'}${e.label ? '|' + e.label + '|' : ''} ${e.to}\n`));
    M.nodes.filter((n) => F.has(n.id)).forEach((n) => { if (n.kind) out += `  %%@kind ${n.id} ${n.kind}\n`; if (n.subtitle) out += `  %%@subtitle ${n.id} ${q(n.subtitle)}\n`; if (n.plain) out += `  %%@plain ${n.id} ${n.plainName ? q(n.plainName) + ' ' : ''}${q(n.plain)}\n`; const r = (n.rows || []).filter((id) => F.has(id)); if (r.length) out += `  %%@rows ${n.id} ${r.join(' ')}\n`; });
    out += '  %%@relay\n';
    M.steps.forEach((st) => { out += `  %%@step ${st.id} ${q(st.caption)}\n`; st.phases.forEach((p, pi) => { if (pi) out += '  %%@then\n';
      p.sends.filter((x) => F.has(x.from) && F.has(x.to)).forEach((x) => (out += `  %%@send ${x.from} -> ${x.to}${x.label ? ' ' + q(x.label) : ''}${x.tone ? (x.label ? ' ' : ' "" ') + x.tone : ''}\n`));
      p.writes.filter((w) => F.has(w.id) && (w.type !== 'owner' || !w.owner || F.has(w.owner))).forEach((w) => (out += w.type === 'owner' ? `  %%@owner ${w.id} ${w.owner || '-'}\n` : `  %%@state ${w.id} ${w.state}${w.detail ? ' ' + q(w.detail) : ''}\n`)); }); });
    out += `  %%@poster ${step.id}\n` + (M.summary ? `  %%@summary ${q(M.summary)}\n` : '');
    return { src: out, ids: [...F] };
  }

  function hopsHtml(M, step, t) {
    const hs = hops(M, step, t);
    if (!hs.length) return '';
    const multi = step.phases.filter((p) => p.sends.length).length > 1;
    return `<ol class="relay-hops${multi ? ' is-multi' : ''}">` + hs.map((h) => {
      const word = h.tone === 'blocked' && h.status === 'done' ? 'Blocked' : h.tone === 'blocked' && h.status === 'flying' ? 'In flight' : t === null ? '' : h.status === 'done' ? 'Delivered' : h.status === 'flying' ? 'In flight' : 'Next';
      const refused = h.tone === 'blocked' && h.status === 'done', tone = h.tone === 'blocked' ? (refused ? 'blocked' : '') : h.tone, label = h.tone === 'blocked' && !refused ? null : h.label;
      return `<li class="is-${h.status}${tone ? ' is-' + tone : ''}">${multi ? `<span class="hop-n">${h.n}</span>` : ''}<span class="hop-route">${esc(h.from)} <span class="hop-arrow" aria-label="to">→</span> ${esc(list(h.to))}</span>${label ? `<span class="hop-msg">${esc(label)}</span>` : ''}${word ? `<span class="hop-status">${word}</span>` : ''}</li>`;
    }).join('') + '</ol>';
  }

  function transcript(M) {
    const T = (id) => M.byId[id].say;
    return '<ol class="relay-script">' + M.steps.map((s) => {
      let h = `<li><p class="script-cap"><span class="script-n">${s.index + 1}</span>${esc(s.caption)}</p><ul>`;
      s.phases.forEach((p) => {
        hops(M, { phases: [p] }, null).forEach((x) => (h += `<li>${esc(x.from)} sends ${x.label ? '“' + esc(x.label) + '” ' : ''}to ${esc(list(x.to))}${x.tone === 'blocked' ? '. The attempt is blocked' : x.tone === 'attention' ? '. It needs attention' : ''}.</li>`));
        p.writes.forEach((w) => {
          if (w.type === 'state') h += `<li>${esc(T(w.id))} is ${C.STATE_WORD[w.state].toLowerCase()}${w.detail ? ': ' + esc(w.detail) : ''}.</li>`;
          else h += w.owner ? `<li>${esc(T(w.id))} is held by ${esc(T(w.owner))}.</li>` : `<li>${esc(T(w.id))} is released.</li>`;
        });
      });
      return h + '</ul></li>';
    }).join('') + '</ol>';
  }

  // Direction B at compact width: a roster. Relationships are words, not lines.
  function roster(M, snap) {
    const T = (id) => M.byId[id].say;
    const item = (n) => {
      const st = snap && n.hasStatus ? snap[n.id] : null, rel = [];
      const holds = snap ? M.nodes.filter((x) => snap[x.id].owner === n.id).map((x) => x.title) : [];
      if (holds.length) rel.push('holds ' + list(holds));
      if (snap && snap[n.id].owner) rel.push('held by ' + T(snap[n.id].owner));
      const outs = M.edges.filter((e) => e.from === n.id).map((e) => (e.label ? e.label + ': ' : '') + T(e.to));
      if (outs.length) rel.push('to ' + outs.join(', '));
      return `<li class="ros-item${st ? ' is-' + st.state : ''}"><span class="ros-name${/[A-Z]/.test(n.title) ? '' : ' is-code'}">${esc(n.title)}</span>${n.subtitle ? `<span class="ros-sub">${esc(n.subtitle)}</span>` : ''}${st ? `<span class="ros-state">${C.STATE_WORD[st.state]}${st.detail ? ' · ' + esc(st.detail) : ''}</span>` : ''}${rel.length ? `<span class="ros-rel">${esc(rel.join(' · '))}</span>` : ''}</li>`;
    };
    let h = '<div class="relay-roster">';
    const seen = new Set();
    M.groups.forEach((g) => { h += `<p class="ros-group">${esc(g.title)}</p><ul>` + g.members.map((id) => (seen.add(id), item(M.byId[id]))).join('') + '</ul>'; });
    const rest = M.nodes.filter((n) => !seen.has(n.id));
    if (rest.length) h += '<ul>' + rest.map(item).join('') + '</ul>';
    return h + '</div>';
  }

  const ICON = {
    play: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.2v9.6L10.5 6z" fill="currentColor"/></svg>',
    pause: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5h2.6v9H2.5zM6.9 1.5h2.6v9H6.9z" fill="currentColor"/></svg>',
    replay: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6a3.8 3.8 0 1 0 1.3-2.9M2 1.4v2.2h2.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  function figure(target, o) {
    const src = o.src || window.RelayScenes[o.scene];
    let M = model(src);
    // RULE: the default embed is quiet. The full walkthrough is opt-in (expanded) or one disclosure away.
    if (o.quiet == null) o.quiet = !o.expanded;
    // RULE: on a narrow screen a story opens on the neighbourhood of its current step; the full map is one tap away.
    if (o.near == null) o.near = o.quiet && o.w < 480 && o.t == null && !o.proposal && !o.facts && !o.key && o.chrome !== false;
    // Focused neighbourhood: on a narrow screen a story opens on the parts the current step touches, not the whole map.
    let near = null;
    if (o.near && M.steps.length) { const sid = o.step || M.poster || M.steps[0].id, sub = nearSource(M, sid); near = { shown: sub.ids.length, total: M.nodes.length }; M = model(sub.src); }
    M.view = { plain: !!o.plain, ids: !!o.ids };
    // RULE: in plain-words view the plain name is the primary label. The technical name stays in the source and the agent outline.
    if (o.plain) M.nodes.forEach((n) => { if (n.plainName) { n.tech = n.title; n.title = n.plainName; n.say = n.plainName; } });
    const story = M.steps.length > 0 && o.chrome !== false;
    const treat = o.treat || 'A';
    const compact = o.w < 480;
    // RULE: the story panel sits beside the drawing only when that costs the drawing nothing.
    let Lfull = C.layout(M, { W: o.w, treat, force: o.force });
    // RULE: when no arrangement fits without breaking a name inside a word, the drawing keeps its natural size in a labelled, keyboard-scrollable region. Caption, summary, hop list and transcript still reflow.
    const scrolls = !o.force && Lfull.broken > 0;
    if (scrolls) Lfull = C.layout(M, { W: 4000, treat });
    const stageHtml = (d) => (scrolls ? `<div class="relay-stage relay-stage--scroll" tabindex="0" role="group" aria-label="Diagram, scrolls sideways">${d}</div><p class="relay-scrollnote">The diagram is wider than this column. Scroll it sideways, or read the sequence below.</p>` : `<div class="relay-stage">${d}</div>`);
    const Lside = story && !o.quiet && o.panel !== 'below' && o.w >= 940 ? C.layout(M, { W: o.w - 360, treat, force: o.force }) : null;
    const same = (a, b) => a.tr.o === b.tr.o && !!a.tr.fold === !!b.tr.fold && !!a.tr.shrink === !!b.tr.shrink && a.tr.route === b.tr.route;
    const side = !!Lside && same(Lside, Lfull);
    const L = side ? Lside : Lfull;
    const st = {
      mode: o.mode || (M.steps.length ? 'preview' : 'static'),
      t: null,
      open: o.transcript === 'open' || o.mode === 'reduced' || o.mode === 'noscript',
    };
    const posterId = M.poster || (M.steps[0] && M.steps[0].id);
    if (M.steps.length) st.t = o.t !== undefined && o.t !== null ? o.t : C.settledTime(M, o.step || posterId);

    const el = document.createElement('figure');
    el.className = `relay relay--${treat}${side ? ' relay--side' : ' relay--stack'}${compact ? ' relay--compact' : ''}${o.gray ? ' relay--gray' : ''}${o.plain ? ' relay--plain' : ''}${M.steps.length && o.chrome === false ? ' relay--bare' : ''}`;
    if (o.theme) el.dataset.theme = o.theme;
    el.style.width = o.w + 'px';
    target.appendChild(el);

    function paint() {
      const f = M.steps.length ? C.frameAt(M, st.t) : null;
      const useRoster = treat === 'B' && compact && M.nodes.length > 3;
      const drawing = useRoster ? roster(M, f && f.snap) : C.render(L, M, f, { label: o.label || M.summary || 'System diagram' });
      if (!story) { el.innerHTML = extrasTop(M, o) + stageHtml(drawing) + extras(M, o) + (M.steps.length ? '' : `<figcaption class="relay-inventory">${M.nodes.length} components, ${M.edges.length} connections. ${esc(M.edges.map((e) => M.byId[e.from].title + ' to ' + M.byId[e.to].title + (e.label ? ' (' + e.label + ')' : '')).join('; '))}.</figcaption>`); return; }
      const n = M.steps.length, i = f.step.index;
      const badge = { preview: 'Preview', playing: 'Playing', paused: 'Paused', selected: 'Inspecting', complete: 'Complete', reduced: 'Reduced motion', noscript: 'Preview' }[st.mode];
      const now = nowSummary(M, f.snap);
      const head = `<header class="relay-head"><p class="relay-step"><span class="relay-badge is-${st.mode}">${badge}</span><span>Step ${i + 1} of ${n}</span></p><p class="relay-caption">${esc(f.step.caption)}</p>${now.length ? '<dl class="relay-now">' + now.map((r) => `<div class="now-${r[0].toLowerCase()}"><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('') + '</dl>' : ''}${hopsHtml(M, f.step, st.mode === 'playing' || st.mode === 'paused' ? st.t : null)}</header>`;
      const btn = (act, label, icon, primary) => `<button type="button" class="relay-btn${primary ? ' is-primary' : ''}" data-act="${act}">${icon || ''}<span>${label}</span></button>`;
      let controls = '';
      if (st.mode === 'preview') controls = btn('play0', 'Play from start', ICON.play, true);
      else if (st.mode === 'playing') controls = btn('pause', 'Pause', ICON.pause, true) + btn('replay', 'Replay', ICON.replay);
      else if (st.mode === 'paused' || st.mode === 'selected') controls = btn('continue', 'Continue', ICON.play, true) + btn('replay', 'Replay', ICON.replay);
      else if (st.mode === 'complete') controls = btn('replay', 'Replay', ICON.replay, true);
      else if (st.mode === 'reduced') controls = btn('prev', 'Previous step') + btn('next', 'Next step', '', true);
      const frac = st.mode === 'preview' || st.mode === 'noscript' ? 0 : st.mode === 'complete' ? 1 : Math.max(0, Math.min(1, (st.t - f.step.start) / f.step.dur));
      const prog = '';
      // RULE: while a transfer is moving or has just landed, the strip names it (sender, receiver, message, outcome). Otherwise it carries the step caption. It wraps and is never clamped.
      const miniText = () => {
        const hs = st.t === null || st.t === undefined ? [] : hops(M, f.step, st.t).filter((h) => h.status !== 'later');
        if (!hs.length || (st.mode !== 'playing' && st.mode !== 'paused')) return esc(f.step.caption);
        const h = hs.filter((x) => x.status === 'flying').pop() || hs[hs.length - 1];
        const word = h.status === 'flying' ? 'in flight' : h.tone === 'blocked' ? 'blocked' : 'delivered';
        const label = h.tone === 'blocked' && h.status !== 'done' ? null : h.label;
        return `${esc(h.from)} → ${esc(list(h.to))}${label ? ' · “' + esc(label) + '”' : ''} · ${word}`;
      };
      const bar = st.mode === 'noscript' ? '' : `<div class="relay-controls"><div class="relay-btns">${controls}</div>${compact ? `<p class="relay-mini"><b class="idx-n is-ring" style="--p:${frac.toFixed(3)}" aria-label="Step ${i + 1} of ${n}">${i + 1}</b><span>${miniText()}</span></p>` : ''}${prog}</div>`;
      const idx = `<ol class="relay-index" aria-label="Steps">` + M.steps.map((s) => {
        const cur = s.index === i, inner = `<span class="idx-n${cur ? ' is-ring' : ''}"${cur ? ` style="--p:${frac.toFixed(3)}"` : ''}>${s.index + 1}</span><span class="idx-cap">${esc(s.caption)}</span>`;
        return st.mode === 'noscript' ? `<li class="${cur ? 'is-current' : ''}">${inner}</li>` : `<li><button type="button" data-step="${s.id}"${cur ? ' aria-current="step"' : ''}${o.focus === s.id ? ' class="is-focus"' : ''}>${inner}</button></li>`;
      }).join('') + '</ol>';
      const script = `<details class="relay-transcript"${st.open ? ' open' : ''}><summary>Read full sequence</summary>${transcript(M)}</details>`;
      if (o.quiet) {
        // Quiet default: the diagram, one enclosed strip (primary action, step number, one caption, back and next), and everything else behind one disclosure.
        const prim = st.mode === 'playing' ? btn('pause', 'Pause', ICON.pause, true) : st.mode === 'complete' ? btn('replay', 'Replay', ICON.replay, true) : st.mode === 'preview' ? btn('play0', 'Play', ICON.play, true) : btn('continue', 'Play', ICON.play, true);
        const strip = `<div class="relay-quiet"><div class="q-main">${prim}<p class="q-cap"><span>${miniText()}</span><span class="q-of">Step ${i + 1} of ${n}</span></p></div><div class="q-nav">${btn('prev', 'Back')}${btn('next', 'Next')}</div></div>`;
        const nearNote = near ? `<p class="relay-near">Showing the ${near.shown} parts this step touches, of ${near.total}. <button type="button" class="relay-link" data-act="map">Show the full map</button></p>` : '';
        const nowHtml = now.length ? '<dl class="relay-now">' + now.map((r) => `<div class="now-${r[0].toLowerCase()}"><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('') + '</dl>' : '';
        el.innerHTML = stageHtml(drawing) + nearNote + strip + (M.summary ? `<figcaption class="relay-summary">${esc(M.summary)}</figcaption>` : '') + `<details class="relay-more"${o.more ? ' open' : ''}><summary>Walkthrough: ${n} steps</summary>${nowHtml}${hopsHtml(M, f.step, null)}${idx}${script}</details>` + extras(M, o);
        return;
      }
      el.innerHTML = head + stageHtml(drawing) + bar + idx + script + extras(M, o) + (M.summary ? `<figcaption class="relay-summary">${esc(M.summary)}</figcaption>` : '');
    }
    paint();

    if (o.live && story) {
      let raf = 0, last = 0;
      const tick = (ts) => {
        if (st.mode !== 'playing') return;
        st.t += last ? Math.min(ts - last, 100) : 0; last = ts; // a hidden tab never advances the story
        if (st.t >= M.total) { st.t = M.total; st.mode = 'complete'; repaint(); return; }
        repaint(true);
        raf = requestAnimationFrame(tick);
      };
      const repaint = (keep) => {
        const act = document.activeElement && el.contains(document.activeElement) ? (document.activeElement.dataset.act || document.activeElement.dataset.step) : null;
        const open = el.querySelector('details') && el.querySelector('details').open;
        st.open = !!open;
        paint();
        if (act) { const b = el.querySelector(`[data-act="${act}"],[data-step="${act}"]`) || el.querySelector('.relay-btn'); if (b) b.focus({ preventScroll: true }); }
      };
      const start = () => { last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
      el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        const a = b.dataset.act;
        if (b.dataset.step) { st.mode = 'selected'; st.t = C.settledTime(M, b.dataset.step); repaint(); return; }
        if (a === 'play0' || a === 'replay') { st.t = 0; st.mode = 'playing'; repaint(); start(); }
        else if (a === 'pause') { st.mode = 'paused'; repaint(); }
        else if (a === 'continue') { st.mode = 'playing'; repaint(); start(); }
        else if (a === 'prev' || a === 'next') { const k = Math.max(0, Math.min(M.steps.length - 1, M.steps.indexOf(C.frameAt(M, st.t).step) + (a === 'next' ? 1 : -1))); st.mode = 'selected'; st.t = C.settledTime(M, M.steps[k].id); repaint(); }
        else if (a === 'map') { cancelAnimationFrame(raf); figure(target, Object.assign({}, o, { near: false })); }
      });
      el.addEventListener('toggle', (ev) => { if (ev.target.open && st.mode === 'playing') { st.mode = 'paused'; st.open = true; paint(); } }, true);
    }
    return { el, M, L };
  }

  window.Relay = { figure, model, outline };
})();
