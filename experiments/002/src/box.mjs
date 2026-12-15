// Node box sizing from a measure function. Pure: the caller injects measure(text, role) -> px.
import { ROLES } from './corpus.mjs';

export const PAD = 12, GLYPH = 16, GAP = 8, FOCUS = 5, PITCH = 16;
export const ROW = { name: 20, line: 18, gap: 4 };
const GLYPH_KINDS = new Set(['gateway', 'external', 'client', 'worker', 'host', 'queue', 'store', 'decision']);

/** Greedy word wrap. A word wider than maxW is broken at grapheme boundaries and flagged. */
export function wrap(text, role, maxW, measure) {
  const lines = []; let cur = ''; let broke = false;
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  for (const word of text.split(' ')) {
    const trial = cur ? `${cur} ${word}` : word;
    if (measure(trial, role) <= maxW) { cur = trial; continue; }
    if (cur) { lines.push(cur); cur = ''; }
    if (measure(word, role) <= maxW) { cur = word; continue; }
    broke = true; let piece = '';
    for (const { segment } of seg.segment(word)) {
      if (measure(piece + segment, role) <= maxW || !piece) piece += segment; else { lines.push(piece); piece = segment; }
    }
    cur = piece;
  }
  if (cur) lines.push(cur);
  return { lines, broke };
}

const longestWord = (text, role, measure) => Math.max(...text.split(' ').map((w) => measure(w, role)));

/** Everything that can appear in a node across all states. */
export function nodeSpec(nd, { degree = { in: 0, out: 0 }, stack = null, hasOwner = false } = {}) {
  const idLike = /^[\w.\-]+$/.test(nd.name) && /[.\-]/.test(nd.name);
  const statuses = [...new Set(nd.states.map((s) => s.word))];
  const details = [...new Set(nd.states.map((s) => s.detail).filter(Boolean))];
  const owners = [...new Set(nd.owners)].map((o) => `${nd.kind === 'host' ? 'Locked' : 'Held'} by ${o}`);
  return { id: nd.id, name: nd.name, nameRole: idLike ? 'id' : 'name', subtitle: nd.subtitle, kind: nd.kind, statuses: statuses.length ? [...new Set([...statuses, 'Idle'])] : [], details, owners: owners.length ? [...owners, 'Free'] : [], stack, degree, hasGlyph: GLYPH_KINDS.has(nd.kind) };
}

/** Smallest width at which no word breaks inside any text element. */
export function minWidth(spec, measure) {
  const lead = spec.hasGlyph ? GLYPH + GAP : 0;
  const parts = [lead + longestWord(spec.name, spec.nameRole, measure)];
  if (spec.subtitle) parts.push(longestWord(spec.subtitle, 'subtitle', measure));
  for (const s of spec.statuses) parts.push(GLYPH + GAP + measure(s, 'status'));
  for (const d of spec.details) parts.push(longestWord(d, 'detail', measure));
  for (const o of spec.owners) parts.push(longestWord(o, 'status', measure));
  if (spec.stack) parts.push(longestWord(spec.stack, 'status', measure));
  return Math.max(...parts) + 2 * PAD;
}

/** Box at width W. Reserves the maximum height over all states. */
export function boxAt(spec, W, measure) {
  const inner = W - 2 * PAD;
  const lead = spec.hasGlyph ? GLYPH + GAP : 0;
  const nm = wrap(spec.name, spec.nameRole, inner - lead, measure);
  let h = 2 * PAD + nm.lines.length * ROW.name;
  let broke = nm.broke;
  const add = (lines) => { h += ROW.gap + lines * ROW.line; };
  if (spec.subtitle) { const w = wrap(spec.subtitle, 'subtitle', inner, measure); broke ||= w.broke; add(w.lines.length); }
  if (spec.statuses.length) add(1);
  const dl = Math.max(0, ...spec.details.map((d) => { const w = wrap(d, 'detail', inner, measure); broke ||= w.broke; return w.lines.length; }));
  if (dl) add(dl);
  if (spec.owners.length) { const ol = Math.max(...spec.owners.map((o) => { const w = wrap(o, 'status', inner, measure); broke ||= w.broke; return w.lines.length; })); add(ol); }
  if (spec.stack) add(1);
  const portAxis = (Math.max(spec.degree.in, spec.degree.out) + 1) * PITCH; // ports on one side, 16 px pitch
  return { w: W, h: Math.max(h, portAxis), contentH: h, portAxis, broke };
}

/** Preferred width: name, subtitle and status on one line, details at most two lines, capped. */
export function preferredWidth(spec, measure, cap = 220) {
  const min = Math.ceil(minWidth(spec, measure));
  for (let W = min; W <= cap; W++) {
    const inner = W - 2 * PAD, lead = spec.hasGlyph ? GLYPH + GAP : 0;
    if (wrap(spec.name, spec.nameRole, inner - lead, measure).lines.length > 1) continue;
    if (spec.subtitle && wrap(spec.subtitle, 'subtitle', inner, measure).lines.length > 1) continue;
    if (spec.details.some((d) => wrap(d, 'detail', inner, measure).lines.length > 2)) continue;
    return W;
  }
  return cap;
}

/** Width needed along the port axis: the largest of the text-driven width and (ports+1) x pitch. */
export const portWidth = (spec) => (Math.max(spec.degree.in, spec.degree.out) + 1) * PITCH;

export function degrees(block) {
  const d = {};
  for (const [a, b] of block.links) { (d[a] ??= { in: 0, out: 0 }).out++; (d[b] ??= { in: 0, out: 0 }).in++; }
  return d;
}
