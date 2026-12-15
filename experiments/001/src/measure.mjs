// PROVISIONAL rectangles. No font is loaded: widths come from conservative
// per-character advances for the DESIGN.md Switchboard tokens. Both engines get
// exactly these boxes. Replace with real metrics in RFC 002 / 009.
export const TOKENS = {
  name: { size: 15, advance: 0.62 },      // 15/20 semibold humanist sans
  mono: { size: 15, advance: 0.62 },      // identifiers (queue names)
  subtitle: { size: 13, advance: 0.56 },  // 13/18
  heading: { size: 14, advance: 0.58 },   // group heading 14/20 medium
  routeLabel: { size: 13, advance: 0.56 },
  pad: 12, glyph: 16, glyphGap: 8, minWidth: 112,
  groupInset: 16, groupHeading: 20, groupClearance: 12,
  arrow: 8, terminalAir: 8, lane: 12, minText: 13,
};
const T = TOKENS;
// Options (module-level so both engines see identical boxes): advanceScale shrinks
// every advance for the text-size sensitivity check; wrapWidth wraps names at
// spaces and hyphens (Relay rule: wrap words before shrinking type).
export const OPTIONS = { advanceScale: 1, wrapWidth: 0 };
const textW = (s, tok) => Math.ceil([...s].length * tok.size * tok.advance * OPTIONS.advanceScale);
function wrap(s, tok, max) {
  const words = s.split(/(?<=[ -])/);
  const lines = [""];
  for (const w of words) {
    if (lines.at(-1) && textW(lines.at(-1) + w, tok) > max) lines.push(w); else lines[lines.length - 1] += w;
  }
  return lines;
}
export const headingWidth = (s) => textW(s, T.heading) + 8;
export const labelBox = (s) => ({ width: textW(s, T.routeLabel) + 8, height: 18 });

export function measureNode(n) {
  const mono = /[._]/.test(n.label) && !/\s/.test(n.label);
  const glyphW = n.kind ? T.glyph + T.glyphGap : 0;
  const lines = OPTIONS.wrapWidth && !mono ? wrap(n.label, T.name, OPTIONS.wrapWidth - 2 * T.pad - glyphW) : [n.label];
  const nameW = Math.max(...lines.map((l) => textW(l.trim(), mono ? T.mono : T.name)));
  const subW = n.subtitle ? textW(n.subtitle, T.subtitle) : 0;
  const glyph = n.kind ? T.glyph + T.glyphGap : 0;
  let width = Math.max(T.minWidth, Math.max(nameW + glyph, subW) + 2 * T.pad);
  let height = 2 * T.pad + 20 * lines.length + (n.subtitle ? 18 : 0);
  if (n.shape === "store") height += 10;          // cylinder cap
  if (n.shape === "decision") { width = Math.ceil(width * 1.4); height = Math.ceil(height * 1.6); }
  return { width, height };
}

export function measureGraph(g) {
  const sizes = {};
  for (const n of g.nodes.values()) sizes[n.id] = measureNode(n);
  return sizes;
}
