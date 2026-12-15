// Collects browser measurements for every condition. Output: out/browser.json
import fs from 'node:fs';
import { session, svgDocSession } from './browser.mjs';
import { parseBlocks, storyStrings, stressStrings, ROLES } from './corpus.mjs';

const blocks = parseBlocks();
const all = [...storyStrings(blocks), ...stressStrings()];
const items = [...new Map(all.map((s) => [`${s.role}|${s.text}`, { id: `${s.role}|${s.text}`, text: s.text, role: s.role, stress: s.stress ?? null, ...ROLES[s.role] }])).values()];
// size sweep: does width scale linearly with font size?
const sweepText = ['Locked by Agent 1', 'Idempotency keys', 'opens after 5 failures', 'site-commands', 'Question held', 'Request builder'];
const sweep = sweepText.flatMap((t) => [12, 13, 14, 15, 16, 24].map((size) => ({ id: `sweep|${size}|${t}`, text: t, role: 'sweep', size, weight: 400, family: 'ui' })));
// ink probes: every glyph whose side bearing is negative, alone, so overhang is not hidden inside a string
const tbl = (id) => JSON.parse(fs.readFileSync(`out/tables/${id}.json`, 'utf8'));
const inkChars = new Set();
for (const id of ['ui-400', 'ui-600']) { const t = tbl(id); for (const [cp, [a, b]] of Object.entries(t.ink)) if (a < 0 || (t.adv[cp] ?? 0) - b < 0) { const ch = String.fromCodePoint(Number(cp)); if (!/\p{M}/u.test(ch)) inkChars.add(ch); } }
const probes = [...inkChars].flatMap((c) => [['name', 600], ['detail', 400]].map(([role, w]) => ({ id: `${role}|${c}`, text: c, role, stress: 'ink-probe', ...ROLES[role], weight: w })));
const all2 = [...new Map([...items, ...sweep, ...probes].map((i) => [i.id, i])).values()];

// per-character advances of the real system faces on this machine, folded into the fallback envelope
const cwItems = [];
// sampled at the real sizes: San Francisco switches optical size with font size, so 100 px advances do not transfer
for (const size of [12, 13, 14, 15, 16]) for (const w of [400, 500, 600]) for (let cp = 0x20; cp <= 0xff; cp++) if (cp < 0x7f || cp >= 0xa0) cwItems.push({ id: `cw|${w}|${cp}|${size}`, text: String.fromCodePoint(cp), size, weight: w, family: 'ui' });
const engines = (process.env.ENGINES ?? 'chromium,webkit').split(',');
const out = { cw: [], items: all2.map(({ id, text, role, stress, size, weight, family, tabular }) => ({ id, text, role, stress: stress ?? null, size, weight, family, tabular: !!tabular })), runs: [] };
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
async function add(meta, fn) {
  try { const r = await fn(); out.runs.push({ ...meta, ...r }); log('ok', JSON.stringify(meta)); }
  catch (e) { out.runs.push({ ...meta, error: e.message.split('\n')[0] }); log('FAIL', JSON.stringify(meta), e.message.split('\n')[0]); }
}

for (const engine of engines) {
  for (const dpr of [1, 2]) for (const kern of ['normal', 'none']) {
    await add({ cond: 'loaded', engine, dpr, kern, tr: 'auto' }, () => session({ engine, dpr, mode: 'loaded', items: all2, opt: { kern, tr: 'auto', ink: engine === 'chromium' && dpr === 1 } }));
  }
  for (const kern of ['normal', 'none']) await add({ cond: 'loaded', engine, dpr: 1, kern, tr: 'geometricPrecision' }, () => session({ engine, dpr: 1, mode: 'loaded', items: all2, opt: { kern, tr: 'geometricPrecision' } }));
  for (const fam of [null, 'Helvetica Neue', 'Arial']) {
    try { const r = await session({ engine, dpr: 1, mode: fam ? 'loaded' : 'none', items: cwItems, opt: { kern: 'none' }, forced: fam ?? undefined }); out.cw.push({ engine, family: fam ?? 'system-ui stack', widths: Object.fromEntries(Object.entries(r.loaded).map(([k, v]) => [k, v.adv])) }); log('ok cw', engine, fam); } catch (e) { log('FAIL cw', engine, fam, e.message.split('\n')[0]); }
  }
  for (const zoom of [2, 3]) await add({ cond: 'zoom', engine, dpr: 1, kern: 'none', zoom }, () => session({ engine, dpr: 1, mode: 'loaded', items: all2, opt: { kern: 'none', zoom } }));
  await add({ cond: 'before-after', engine, dpr: 1, kern: 'none' }, () => session({ engine, dpr: 1, mode: 'before-after', items: all2, opt: { kern: 'none' } }));
  await add({ cond: 'failed', engine, dpr: 1, kern: 'none' }, () => session({ engine, dpr: 1, mode: 'failed', items: all2, opt: { kern: 'none' } }));
  await add({ cond: 'system-only', engine, dpr: 1, kern: 'none' }, () => session({ engine, dpr: 1, mode: 'none', items: all2, opt: { kern: 'none' } }));
  for (const forced of ['Arimo', 'Roboto', 'Noto Sans', 'DejaVu Sans', 'Arial', 'Helvetica Neue']) {
    await add({ cond: 'forced', engine, dpr: 1, kern: 'none', forced }, () => session({ engine, dpr: 1, mode: 'loaded', items: all2.filter((i) => i.family === 'ui'), opt: { kern: 'none' }, forced }));
  }
  for (const dpr of [1, 2]) for (const embed of [true, false]) {
    await add({ cond: 'svgdoc', engine, dpr, kern: 'none', embed }, () => svgDocSession({ engine, dpr, items: all2, embed, opt: { kern: 'none' } }));
  }
  await add({ cond: 'svgdoc', engine, dpr: 1, kern: 'normal', embed: true }, () => svgDocSession({ engine, dpr: 1, items: all2, embed: true, opt: { kern: 'normal' } }));
}
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync('out/browser.json', JSON.stringify(out));
log('wrote out/browser.json', out.runs.length, 'runs');
if (out.runs.some(r => r.error) || out.cw.length !== 3 * engines.length) {
  throw new Error('Incomplete browser measurements. See FAIL entries above.');
}
