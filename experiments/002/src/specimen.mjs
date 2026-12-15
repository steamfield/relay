// Generates the specimen sheet (standalone SVGs) from the pure estimator, then screenshots them.
// Output: ../../evidence/002/specimen/*
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { measure } from './metrics.mjs';
import { ROLES, parseBlocks, stressStrings, mirroredRows } from './corpus.mjs';
import { CANDIDATE, MONO, SYSTEM_STACK, MONO_STACK, files } from './fonts.mjs';
import { nodeSpec, boxAt, wrap, minWidth, degrees, PAD, GLYPH, GAP, ROW } from './box.mjs';
import { pw } from './browser.mjs';
import { analyze } from './analyze.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(HERE, '../../../evidence/002/specimen');
fs.mkdirSync(DIR, { recursive: true });
const T = (id) => JSON.parse(fs.readFileSync(path.resolve(HERE, `../out/tables/${id}.json`), 'utf8'));
const ui = { 400: T('ui-400'), 500: T('ui-500'), 600: T('ui-600') }, mono = T('mono-400');
const r = analyze();
const MARGIN = r.margin.marginPx;

// envelope for the system-stack variant: built by analyze.mjs (stand-in faces plus measured system faces)
const env = r.envelope;
const envMono = { meta: { upem: 1000 }, adv: Object.fromEntries(Object.keys(mono.adv).map((k) => [k, 620])), tnum: {}, pairs: {}, tpairs: {}, ink: {} };

const variants = {
  candidate: { m: (t, role) => { const s = ROLES[role]; return measure(s.family === 'mono' ? mono : ui[s.weight], t, s.size, { kern: false, tabular: !!s.tabular }).advance + MARGIN; }, raw: (t, role) => { const s = ROLES[role]; return measure(s.family === 'mono' ? mono : ui[s.weight], t, s.size, { kern: false, tabular: !!s.tabular }).advance; } },
  fallback: { m: (t, role) => { const s = ROLES[role]; return measure(s.family === 'mono' ? envMono : env[s.weight], t, s.size, { kern: false }).advance + MARGIN; }, raw: (t, role) => { const s = ROLES[role]; return measure(s.family === 'mono' ? envMono : env[s.weight], t, s.size, { kern: false }).advance; } },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const UI = `"${CANDIDATE.family}", ${SYSTEM_STACK}`, MONOF = `"${MONO.family}", ${MONO_STACK}`;

function sheet(variant, { embed, ticks }) {
  const V = variants[variant];
  const out = []; const chars = new Set();
  const W = 1120; const L = 24;
  const text = (x, y, s, role, o = {}) => {
    const spec = ROLES[role]; s = s.normalize('NFC'); [...s].forEach((c) => chars.add(c));
    const fam = spec.family === 'mono' ? MONOF : UI;
    out.push(`<text x="${x}" y="${y}" data-role="${role}" style="font-family:${fam.replace(/"/g, "'")};font-size:${spec.size}px;font-weight:${spec.weight};fill:${o.fill ?? 'var(--ink)'};${spec.tabular ? 'font-variant-numeric:tabular-nums;' : ''}${o.anchor ? `text-anchor:${o.anchor};` : ''}">${esc(s)}</text>`);
    if (ticks) { const a = V.raw(s, role); const x2 = o.anchor === 'end' ? x : x + a; out.push(`<line x1="${x2}" x2="${x2}" y1="${y - spec.size}" y2="${y + 3}" stroke="#d02a2a" stroke-width="1" opacity=".75"/>`); }
  };
  let y = 40;
  text(L, y, `Relay type specimen · ${variant} · margin ${MARGIN} px · red ticks mark the server-estimated end of each line`, 'caption'); y += 28;

  // ---- A. plates ----------------------------------------------------------------
  const blocks = parseBlocks(); const find = (k, id) => { const b = blocks.find((x) => x.key === k); return { b, n: b.nodes[id] }; };
  const picks = [['Examples/platform.md#1', 'gateway', 'plate'], ['Scenarios.md#1', 'mini', 'host'], ['Scenarios.md#3', 'receipt', 'wait'], ['Scenarios.md#3', 'jobs', 'plain'], ['Scenarios.md#2', 'commands', 'wait'], ['Examples/platform.md#1', 'orders', 'plain'], ['Scenarios.md#3', 'archive', 'plain']];
  const PW = 188; let x = L, rowTop = y, rowH = 0;
  for (const [key, id, style] of picks) {
    const { b, n } = find(key, id); if (!n) continue;
    const spec = nodeSpec(n, { degree: degrees(b)[id] ?? { in: 0, out: 0 }, stack: id === 'orders' ? '6 parts inside' : null });
    const bx = boxAt(spec, PW, V.m);
    if (x + PW > W - L) { x = L; rowTop += rowH + 24; rowH = 0; }
    const fill = style === 'plate' ? '#121816' : style === 'wait' ? '#F4B740' : '#ffffff', ink = style === 'plate' ? '#ffffff' : '#121816';
    out.push(`<rect x="${x}" y="${rowTop}" width="${PW}" height="${bx.h}" rx="2" fill="${fill}" stroke="${style === 'plain' || style === 'host' ? '#74817C' : 'none'}" stroke-width="1.25"/>`);
    if (bx.broke) out.push(`<text x="${x + 4}" y="${rowTop - 4}" style="font:11px monospace;fill:#d02a2a">word broken at grapheme boundary</text>`);
    let ty = rowTop + PAD + 15; const lead = spec.hasGlyph ? GLYPH + GAP : 0;
    if (spec.hasGlyph) out.push(`<rect x="${x + PAD}" y="${rowTop + PAD + 1}" width="14" height="14" fill="none" stroke="${ink}" stroke-width="1.5"/>`);
    const nm = wrap(spec.name, spec.nameRole, PW - 2 * PAD - lead, V.m);
    for (const ln of nm.lines) { text(x + PAD + lead, ty, ln, spec.nameRole, { fill: ink }); ty += ROW.name; }
    ty += ROW.gap - 5;
    const line = (s, role, fill) => { for (const l of wrap(s, role, PW - 2 * PAD, V.m).lines) { text(x + PAD, ty + 13, l, role, { fill }); ty += ROW.line; } ty += ROW.gap; };
    if (spec.subtitle) line(spec.subtitle, 'subtitle', style === 'plate' ? '#cfd6d2' : '#52605B');
    if (spec.statuses.length) { out.push(`<circle cx="${x + PAD + 6}" cy="${ty + 8}" r="5" fill="none" stroke="${ink}" stroke-width="1.5"/>`); text(x + PAD + GLYPH + GAP, ty + 13, spec.statuses[0], 'status', { fill: ink }); ty += ROW.line + ROW.gap; }
    const det = spec.details.reduce((a, d) => (V.m(d, 'detail') > V.m(a, 'detail') ? d : a), spec.details[0] ?? '');
    if (det) line(det, 'detail', ink);
    if (spec.owners.length) line(spec.owners.reduce((a, o) => (V.m(o, 'status') > V.m(a, 'status') ? o : a)), 'status', ink);
    if (spec.stack) line(spec.stack, 'status', '#2254B5');
    out.push(`<text x="${x}" y="${rowTop + bx.h + 14}" style="font:11px monospace;fill:#74817C">${esc(id)} ${bx.w}×${bx.h} min ${Math.ceil(minWidth(spec, V.m))}</text>`);
    rowH = Math.max(rowH, bx.h + 8); x += PW + 24;
  }
  y = rowTop + rowH + 40;

  // ---- B. six mirrored rows ---------------------------------------------------------
  const BW = 360;
  out.push(`<rect x="${L}" y="${y}" width="${BW}" height="${6 * 30 + 16}" fill="#121816" rx="2"/>`);
  mirroredRows().forEach((r_, i) => {
    const ry = y + 8 + i * 30;
    if (r_.status === 'Waiting') out.push(`<rect x="${L + 4}" y="${ry}" width="${BW - 8}" height="28" fill="#F4B740"/>`);
    const ink = r_.status === 'Waiting' ? '#121816' : '#ffffff';
    text(L + 12, ry + 19, r_.name, /[-.]/.test(r_.name) && !/ /.test(r_.name) ? 'id' : 'name', { fill: ink });
    text(L + 168, ry + 19, r_.status, 'status', { fill: ink });
    if (r_.detail) text(L + BW - 12, ry + 19, r_.detail, 'detail', { fill: ink, anchor: 'end' });
  });
  const numX = L + BW + 60;
  text(numX, y + 20, 'Tabular numerals (right-aligned)', 'heading');
  ['0123456789', '1111111111', '8888888888', '18000 ms', '1,234.50'].forEach((s, i) => text(numX + 220, y + 48 + i * 26, s, 'num', { anchor: 'end' }));
  text(numX + 260, y + 20, 'Proportional', 'heading');
  ['0123456789', '1111111111', '8888888888'].forEach((s, i) => text(numX + 480, y + 48 + i * 26, s, 'detail', { anchor: 'end' }));
  y += 6 * 30 + 16 + 40;

  // ---- C. stress strings in fixed 168 px boxes -----------------------------------------
  const SW = 168; const stress = stressStrings().filter((s) => s.role !== 'caption' && s.role !== 'num');
  let sx = L, sy = y, sh = 0;
  for (const s of stress) {
    const w = wrap(s.text.normalize('NFC'), s.role, SW - 2 * PAD, V.m); const h = 2 * PAD + w.lines.length * 20;
    if (sx + SW > W - L) { sx = L; sy += sh + 14; sh = 0; }
    out.push(`<rect x="${sx}" y="${sy}" width="${SW}" height="${h}" fill="none" stroke="${w.broke ? '#d02a2a' : '#74817C'}" stroke-width="1" stroke-dasharray="${w.broke ? '3 2' : '0'}"/>`);
    w.lines.forEach((l, i) => text(sx + PAD, sy + PAD + 15 + i * 20, l, s.role));
    out.push(`<text x="${sx + 2}" y="${sy + h + 11}" style="font:9px monospace;fill:#74817C">${esc(s.stress)}</text>`);
    sh = Math.max(sh, h + 12); sx += SW + 12;
  }
  y = sy + sh + 24;
  const H = y;
  const faces = [];
  if (embed) {
    const all = [...chars].join('');
    for (const [def, ws] of [[CANDIDATE, CANDIDATE.weights], [MONO, MONO.weights]]) for (const w of ws) {
      const src = files(def).find((f) => f.weight === w && f.subset === 'latin').file; const ext = files(def, ['latin-ext']).find((f) => f.weight === w && f.subset === 'latin-ext').file;
      faces.push({ family: def.family, weight: w, files: [src, ext] });
    }
  }
  return { W, H, out: out.join('\n'), faces, chars: [...chars].join('') };
}

async function finish(name, data, embed) {
  let css = '';
  if (embed) {
    for (const face of data.faces) {
      for (const f of face.files) {
        const b = await subsetFont(fs.readFileSync(f), data.chars, { targetFormat: 'woff2' });
        css += `@font-face{font-family:'${face.family}';font-weight:${face.weight};src:url(data:font/woff2;base64,${b.toString('base64')}) format('woff2');}\n`;
      }
    }
  }
  const notice = embed ? `<!-- Embedded font software: Atkinson Hyperlegible Next and Mono, Copyright 2020-2024 The Atkinson Hyperlegible Next Project Authors (https://github.com/googlefonts/atkinson-hyperlegible-next), SIL Open Font License 1.1, subset to the characters on this sheet. -->\n` : '';
  const svg = `<?xml version="1.0" encoding="UTF-8"?>\n${notice}<svg xmlns="http://www.w3.org/2000/svg" width="${data.W}" height="${data.H}" viewBox="0 0 ${data.W} ${data.H}">\n<style>\n:root{--ink:#121816}\n${css}text{font-kerning:none;font-variant-ligatures:none}\n</style>\n<rect width="100%" height="100%" fill="#fff"/>\n${data.out}\n</svg>\n`;
  fs.writeFileSync(path.join(DIR, `${name}.svg`), svg);
  return svg.length;
}

const cand = sheet('candidate', { embed: true, ticks: true });
const sizeC = await finish('candidate-embedded', cand, true);
await finish('candidate-fontless', cand, false); // same layout, font data removed: what a failed font request leaves behind
const fb = sheet('fallback', { embed: false, ticks: true });
const sizeF = await finish('fallback-envelope', fb, false);
console.log('svg bytes', { candidateEmbedded: sizeC, fallback: sizeF });

const browsers = [['chromium', 1], ['chromium', 2], ['webkit', 1]];
for (const [engine, dpr] of browsers) {
  const b = await pw()[engine].launch(); const ctx = await b.newContext({ deviceScaleFactor: dpr, viewport: { width: 1120, height: 900 } });
  for (const name of ['candidate-embedded', 'candidate-fontless', 'fallback-envelope']) {
    if (engine === 'webkit' && name === 'fallback-envelope') { /* keep: webkit fallback differs from chromium */ }
    const page = await ctx.newPage(); const hh = Number(fs.readFileSync(path.join(DIR, `${name}.svg`), 'utf8').match(/height="(\d+)"/)[1]); await page.setViewportSize({ width: 1120, height: hh });
    await page.goto('file://' + path.join(DIR, `${name}.svg`)); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(DIR, `${name}-${engine}${dpr === 2 ? '-2x' : ''}.png`), clip: { x: 0, y: 0, width: 1120, height: hh }, timeout: 120000 });
    await page.close();
  }
  await b.close();
}
console.log(fs.readdirSync(DIR).join('\n'));
