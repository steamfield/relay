// Build step (uses fontkit, Node only) and the pure measurement function (no deps, no globals).
import * as fontkit from 'fontkit';
import fs from 'node:fs';

const KERN_SET = [];
for (let c = 0x20; c < 0x7f; c++) KERN_SET.push(c);
for (let c = 0xa0; c < 0x100; c++) KERN_SET.push(c);
for (const c of [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026, 0x00d7, 0x00b7]) KERN_SET.push(c);

/** Serializable table: advances per code point (font units), kerning per pair, tabular digits. */
export function buildTable(files, opts = {}) {
  const parts = [files].flat().map((f) => buildOne(f, opts));
  const t = parts[0];
  for (const p of parts.slice(1)) {
    Object.assign(t.adv, p.adv); Object.assign(t.ink, p.ink); Object.assign(t.pairs, p.pairs); Object.assign(t.tpairs, p.tpairs);
    t.meta.chars = Object.keys(t.adv).length;
  }
  return t;
}

function buildOne(file, { kern = true } = {}) {
  const font = fontkit.openSync(file);
  const upem = font.unitsPerEm;
  const adv = {};
  const tnum = {};
  const lay = (s, feats) => font.layout(s, feats).positions.map((p) => p.xAdvance);
  const cps = new Set();
  // every mapped code point (cmap) with its standalone advance
  for (const cp of font.characterSet) cps.add(cp);
  for (const cp of cps) {
    const a = lay(String.fromCodePoint(cp), []);
    adv[cp] = a.length === 1 ? a[0] : null;
    if (adv[cp] === null) delete adv[cp];
  }
  for (let c = 0x30; c <= 0x39; c++) tnum[c] = lay(String.fromCodePoint(c), ['tnum'])[0];
  const tpairs = {};
  for (let a = 0x30; a <= 0x39; a++) for (let b = 0x30; b <= 0x39; b++) {
    const r = lay(String.fromCodePoint(a, b), ['tnum']);
    const dx = r[0] - tnum[a];
    if (dx !== 0) tpairs[`${a},${b}`] = dx;
  }
  const pairs = {};
  if (kern) {
    for (const a of KERN_SET) {
      if (!(a in adv)) continue;
      for (const b of KERN_SET) {
        if (!(b in adv)) continue;
        const r = lay(String.fromCodePoint(a, b), []);
        if (r.length !== 2) continue;
        const dx = r[0] - adv[a];
        if (dx !== 0) pairs[`${a},${b}`] = dx;
      }
    }
  }
  const ink = {};
  for (const cp of cps) {
    const g = font.glyphForCodePoint(cp);
    const bb = g.bbox;
    if (bb && isFinite(bb.minX)) ink[cp] = [bb.minX, bb.maxX];
  }
  return {
    meta: { family: font.familyName, version: String(font.version), upem, glyphs: font.numGlyphs, chars: cps.size, copyright: font.copyright },
    adv, tnum, tpairs, pairs, ink, notdef: font.getGlyph(0).advanceWidth,
  };
}

const WIDE = /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿가-힣豈-﫿︰-﹯＀-｠￠-￦\u{20000}-\u{3fffd}]/u;
const MARK = /\p{M}/u;
const PICT = /\p{Extended_Pictographic}/u;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/**
 * Pure: no DOM, no fontkit, no I/O. Returns the advance in px plus a flag for any
 * code point the table could not answer exactly.
 * opts.kern: apply pair adjustments (default true). opts.tabular: tnum digits.
 * Unmapped code points are estimated conservatively and flagged via `approx`: 1em (default and wide CJK/Hangul),
 * 1.5em pictographs, 0.1em unmapped combining marks.
 */
export function measure(table, text, sizePx, opts = {}) {
  const { kern = true, tabular = false, unknown = 1.0, wide = 1.0, pict = 1.5, mark = 0.1 } = opts;
  const s = text.normalize('NFC');
  const k = sizePx / table.meta.upem;
  let units = 0, approx = 0, prev = null;
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (MARK.test(ch)) { if (!(cp in table.adv)) { approx++; units += mark * table.meta.upem; } prev = null; continue; } // combining mark: zero advance; flagged when the font has no glyph for it
    let a;
    if (tabular && cp in table.tnum) a = table.tnum[cp];
    else if (cp in table.adv) a = table.adv[cp];
    else if (PICT.test(ch)) { a = pict * table.meta.upem; approx++; }
    else if (WIDE.test(ch)) { a = wide * table.meta.upem; approx++; }
    else { a = unknown * table.meta.upem; approx++; }
    if (kern && prev !== null) units += (tabular && cp in table.tnum && prev in table.tnum ? table.tpairs[`${prev},${cp}`] : table.pairs[`${prev},${cp}`]) ?? 0;
    units += a;
    prev = cp in table.adv ? cp : null;
  }
  return { advance: units * k, approx, graphemes: seg ? [...seg.segment(s)].length : [...s].length };
}

/** Ink extents relative to the pen origin and the advance end: {left, right} overhang in px (positive = outside the advance box). */
export function inkOverhang(table, text, sizePx) {
  const s = text.normalize('NFC');
  const chars = [...s];
  if (!chars.length) return { left: 0, right: 0 };
  const k = sizePx / table.meta.upem;
  const first = chars[0].codePointAt(0), last = chars[chars.length - 1].codePointAt(0);
  const fi = table.ink[first], li = table.ink[last];
  const lsb = fi ? fi[0] : 0;
  const rsb = li && table.adv[last] != null ? table.adv[last] - li[1] : 0;
  return { left: Math.max(0, -lsb * k), right: Math.max(0, -rsb * k) };
}

export const loadTable = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
