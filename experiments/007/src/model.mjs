// One model for nested views. Tree, breadcrumb, counts, outline and boundary
// classification all come from buildModel(). Browser-safe: no node imports.
// Substitute for RFC 003 / 011 parsing: a small line scanner that covers only the
// flowchart forms used by Examples/platform.md and Examples/shop.md.

const ID = /^[A-Za-z_][\w-]*$/;
const EDGE = /^(.+?)\s*(==>|-\.->|-->)\s*(?:\|([^|]*)\|)?\s*(\S.*)$/;
const ENDPOINT = /^([A-Za-z_][\w-]*)(?:\[(\()?(.*?)\)?\])?$/;

export function extractFences(markdown) {
  const lines = markdown.split('\n');
  const fences = [];
  let open = null;
  lines.forEach((text, i) => {
    if (!open && /^```mermaid\s*$/.test(text)) open = { start: i + 1, body: [] };
    else if (open && /^```\s*$/.test(text)) { open.end = i + 1; fences.push(open); open = null; }
    else if (open) open.body.push({ n: i + 1, text });
  });
  fences.forEach((f, i) => {
    const prevEnd = i ? fences[i - 1].end : null;
    f.adjacent = prevEnd !== null && lines.slice(prevEnd, f.start - 1).every((l) => l.trim() === '');
  });
  return fences;
}

function parseBlock(fence) {
  const g = { nodes: new Map(), edges: [], groups: [], cmds: [], direction: 'TB', labelConflicts: [] };
  let group = null;
  const touch = (raw, n) => {
    const m = ENDPOINT.exec(raw.trim());
    if (!m) throw Object.assign(new Error(`bad endpoint "${raw}"`), { line: n });
    const [, id, store, label] = m;
    const node = g.nodes.get(id) || { id, label: id, shape: 'box' };
    if (label !== undefined) {
      if (node.declared && node.label !== label) g.labelConflicts.push({ id, was: node.label, now: label, n });
      node.label = label; node.shape = store ? 'store' : 'box'; node.declared = true;
    }
    g.nodes.set(id, node);
    if (group) group.members.add(id);
    return id;
  };
  for (const { n, text } of fence.body) {
    const t = text.trim();
    if (!t) continue;
    if (t.startsWith('%%@')) { g.cmds.push({ n, text: t }); continue; }
    if (t.startsWith('%%')) continue;
    let m;
    if ((m = /^(flowchart|graph)\s+(TB|TD|LR|RL|BT)/.exec(t))) { g.direction = m[2] === 'TD' ? 'TB' : m[2]; continue; }
    if ((m = /^subgraph\s+([\w-]+)\[(.*)\]$/.exec(t))) { group = { id: m[1], title: m[2], members: new Set() }; g.groups.push(group); continue; }
    if (t === 'end') { group = null; continue; }
    if ((m = EDGE.exec(t))) {
      const from = touch(m[1], n), to = touch(m[4], n);
      g.edges.push({ from, to, op: m[2], label: m[3] ?? '' });
      continue;
    }
    touch(t, n);
  }
  return g;
}

function parseCommands(g) {
  const out = { relay: false, view: null, kinds: {}, subtitles: {}, poster: null, steps: [], summary: null, errors: [] };
  let step = null, phase = null;
  for (const { n, text } of g.cmds) {
    const m = /^%%@(\w+)\s*(.*)$/.exec(text);
    const [, cmd, arg] = m;
    const q = (s) => { const x = /"([^"]*)"/.exec(s); return x ? x[1] : null; };
    if (cmd === 'relay') out.relay = true;
    else if (cmd === 'view') {
      const path = arg.split(/\s+/)[0];
      out.view = { path, title: q(arg), n };
    } else if (cmd === 'kind') { const [id, k] = arg.split(/\s+/); out.kinds[id] = k; }
    else if (cmd === 'subtitle') out.subtitles[arg.split(/\s+/)[0]] = q(arg);
    else if (cmd === 'poster') out.poster = arg.trim();
    else if (cmd === 'summary') out.summary = q(arg);
    else if (cmd === 'step') {
      const id = arg.split(/\s+/)[0];
      const dur = /for (\d+)ms/.exec(arg);
      step = { id, caption: q(arg), phases: [], duration: dur ? +dur[1] : null };
      phase = { sends: [], states: [] }; step.phases.push(phase); out.steps.push(step);
    } else if (cmd === 'send') {
      const x = /^(\S+)\s*->\s*(\S+)(?:\s+"([^"]*)")?(?:\s+(blocked))?/.exec(arg);
      phase.sends.push({ from: x[1], to: x[2], label: x[3] ?? '', blocked: !!x[4] });
    } else if (cmd === 'state') {
      const x = /^(\S+)\s+(\S+)(?:\s+"([^"]*)")?/.exec(arg);
      phase.states.push({ id: x[1], state: x[2], detail: x[3] ?? '' });
    } else if (cmd === 'then') { phase = { sends: [], states: [] }; step.phases.push(phase); }
  }
  return out;
}

export const PHASE_MS = 700;

// Language.md "Time and state": each sending phase 700 ms; step lasts the greater of
// 3200 ms and travel + 1500 ms unless an explicit duration is given.
export function buildStory(cmds) {
  if (!cmds.steps.length) return null;
  let at = 0;
  const steps = cmds.steps.map((s) => {
    const travel = s.phases.filter((p) => p.sends.length).length * PHASE_MS;
    const duration = s.duration ?? Math.max(3200, travel + 1500);
    const phases = [];
    let pt = 0;
    for (const p of s.phases) {
      const len = p.sends.length ? PHASE_MS : 0;
      phases.push({ ...p, start: pt, end: pt + len });
      pt += len;
    }
    const out = { id: s.id, caption: s.caption, start: at, settleAt: at + travel, end: at + duration, duration, phases };
    at += duration;
    return out;
  });
  const poster = cmds.poster ?? steps[0].id;
  return { steps, total: at, poster, posterIndex: steps.findIndex((s) => s.id === poster) };
}

// Frame at story time t, or the settled outcome of a step (mode 'settled').
export function sampleStory(story, spec) {
  const states = {};
  const apply = (step, upto) => {
    for (const p of step.phases) if (upto === Infinity || p.end <= upto) p.states.forEach((s) => { states[s.id] = s; });
  };
  if (spec.settledStep !== undefined) {
    story.steps.slice(0, spec.settledStep + 1).forEach((s) => apply(s, Infinity));
    return { stepIndex: spec.settledStep, states, inFlight: [], settled: true };
  }
  const t = Math.min(spec.t, story.total);
  let idx = story.steps.findIndex((s) => t >= s.start && t < s.end);
  if (idx < 0) idx = story.steps.length - 1;
  story.steps.slice(0, idx).forEach((s) => apply(s, Infinity));
  const step = story.steps[idx];
  const local = t - step.start;
  apply(step, local);
  const inFlight = [];
  for (const p of step.phases) {
    if (p.sends.length && local >= p.start && local < p.end) {
      p.sends.forEach((s) => inFlight.push({ ...s, fraction: (local - p.start) / PHASE_MS }));
    }
  }
  return { stepIndex: idx, local, states, inFlight, settled: t >= step.settleAt };
}

function neighborsOf(g, ids) {
  const set = new Set(ids), out = new Set();
  for (const e of g.edges) {
    if (set.has(e.from) && !set.has(e.to)) out.add(e.to);
    if (set.has(e.to) && !set.has(e.from)) out.add(e.from);
  }
  return out;
}

const SEG = /^[A-Za-z_][\w-]*$/;

export function buildModel(markdown, { strict = false } = {}) {
  const fences = extractFences(markdown);
  const errors = [];
  const err = (code, fence, n, msg, extra = {}) => errors.push({ code, line: n ?? fence.start, fenceStart: fence.start, msg, ...extra });
  const views = [];
  let run = null;
  for (const f of fences) {
    let g, c;
    try { g = parseBlock(f); } catch (e) { err('E_SYNTAX', f, e.line, e.message); run = null; continue; }
    c = parseCommands(g);
    if (!c.view) { run = null; continue; }
    const { path, title, n } = c.view;
    const segs = path.split('.');
    if (!segs.every((s) => SEG.test(s))) { err('E_SYNTAX', f, n, `malformed view path "${path}"`); continue; }
    if (segs.length === 1 && !title) { err('E_SYNTAX', f, n, 'a root view requires a title'); continue; }
    if (segs.length > 1 && title) { err('E_SYNTAX', f, n, 'only a root view takes a title'); continue; }
    if (segs.length === 1) run = { root: path, views: new Map() };
    else if (!f.adjacent) run = null; // prose between fences ends the run
    if (!run) { err('E_REFERENCE', f, n, `no root view precedes "${path}" in this run`, { segment: segs[0] }); continue; }
    if (segs.length > 1 && segs[0] !== run.root) { err('E_REFERENCE', f, n, `root "${segs[0]}" is not the open run "${run.root}"`, { segment: segs[0] }); continue; }
    const parentPath = segs.slice(0, -1).join('.');
    const parent = segs.length > 1 ? run.views.get(parentPath) : null;
    if (segs.length > 1 && !parent) { err('E_REFERENCE', f, n, `parent "${parentPath}" is not in this run`, { segment: segs.slice(0, -1).at(-1) }); continue; }
    if (run.views.has(path)) { err('E_CONFLICT', f, n, `duplicate view "${path}"`, { other: run.views.get(path).range }); continue; }
    const id = segs.at(-1);
    let title2 = title, target = null, neighbors = new Set();
    if (parent) {
      const pg = parent.graph;
      const node = pg.nodes.get(id), grp = pg.groups.find((x) => x.id === id);
      if (!parent.locals.has(id) && !(grp && !pg.nodes.has(id))) {
        const isBoundary = parent.boundary.has(id);
        err('E_REFERENCE', f, n, isBoundary ? `"${id}" is an outside neighbor in "${parentPath}", not an interior part` : `"${id}" is not a part or group in "${parentPath}"`, { segment: id });
        continue;
      }
      if (node) { target = { kind: 'part', id }; title2 = node.label; neighbors = neighborsOf(pg, [id]); }
      else { target = { kind: 'group', id }; title2 = grp.title; neighbors = neighborsOf(pg, grp.members); }
    }
    const boundary = new Map();
    const locals = new Set();
    for (const nid of g.nodes.keys()) (parent && neighbors.has(nid) ? boundary.set(nid, nid) : locals.add(nid));
    const view = {
      path, id, title: title2, parent: parent?.path ?? null, children: [], target, graph: g,
      kinds: c.kinds, subtitles: c.subtitles, summary: c.summary, locals, boundary, neighbors,
      range: { start: f.start, end: f.end }, story: buildStory(c), posterStep: c.poster,
    };
    // Cross-check: a boundary id must exist among the real neighbors; flag label drift (lint, not identity).
    view.labelDrift = [...boundary.keys()].filter((b) => {
      const pn = parent.graph.nodes.get(b);
      return pn && g.nodes.get(b).label !== pn.label;
    }).map((b) => ({ id: b, parentLabel: parent.graph.nodes.get(b).label, childLabel: g.nodes.get(b).label }));
    run.views.set(path, view);
    views.push(view);
    if (parent) parent.children.push(view.path);
  }
  const byPath = new Map(views.map((v) => [v.path, v]));
  return finish({ views, byPath, errors, roots: views.filter((v) => !v.parent).map((v) => v.path) }, strict);
}

function finish(model, strict) {
  model.strictFailure = strict && model.errors.length ? model.errors[0] : null;
  return model;
}

// ---- derived values: every consumer reads these ------------------------------

export function interiorCount(model, path) { return model.byPath.get(path).locals.size; }
export function opensTo(model, viewPath, partId) {
  const v = model.byPath.get(viewPath);
  return v.children.find((c) => model.byPath.get(c).id === partId) ?? null;
}
export function ancestors(model, path) {
  const out = [];
  for (let v = model.byPath.get(path); v; v = v.parent ? model.byPath.get(v.parent) : null) out.unshift(v.path);
  return out;
}
export function breadcrumb(model, path) { return ancestors(model, path).map((p) => ({ path: p, title: model.byPath.get(p).title })); }
export function outlineTree(model, rootPath) {
  const node = (p) => {
    const v = model.byPath.get(p);
    return { path: p, title: v.title, count: v.locals.size, hasStory: !!v.story, children: v.children.map(node) };
  };
  return node(rootPath);
}
export function partLabel(view, id) {
  const n = view.graph.nodes.get(id);
  const dupes = [...view.graph.nodes.values()].filter((x) => x.label === n.label);
  if (dupes.length < 2) return n.label;
  const grp = view.graph.groups.find((g) => g.members.has(id));
  const q = view.subtitles[id] ? `${n.shape === 'store' ? 'store' : (view.kinds[id] ?? 'service')}, ${view.subtitles[id]}` : (grp?.title ?? n.shape);
  return `${n.label} (${q})`;
}
export function groupHeaderViews(model, viewPath) {
  const v = model.byPath.get(viewPath);
  return v.children.map((c) => model.byPath.get(c)).filter((c) => c.target.kind === 'group').map((c) => c.id);
}
