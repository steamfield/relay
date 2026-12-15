// Compares the pure estimator with the browser runs and derives margin, envelope, boxes, costs.
// Usage: node src/analyze.mjs            -> writes ../../evidence/002/data/*
//        DEFECT=wrong-weight node src/check.mjs   (see check.mjs)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';
import { measure, inkOverhang } from './metrics.mjs';
import { parseBlocks, ROLES, mirroredRows, digest, SOURCES } from './corpus.mjs';
import { CANDIDATE, MONO, STANDINS, files } from './fonts.mjs';
import { nodeSpec, minWidth, preferredWidth, boxAt, degrees, portWidth, FOCUS, PITCH, PAD } from './box.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../out');
const EVID = path.resolve(HERE, '../../../evidence/002/data');
const T = (id) => JSON.parse(fs.readFileSync(path.join(OUT, 'tables', `${id}.json`), 'utf8'));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
const round = (x, n = 3) => Math.round(x * 10 ** n) / 10 ** n;

export function analyze({ defect = process.env.DEFECT ?? '' } = {}) {
  const B = JSON.parse(fs.readFileSync(path.join(OUT, 'browser.json'), 'utf8'));
  const ui = { 400: T('ui-400'), 500: T('ui-500'), 600: T('ui-600') };
  const mono = T('mono-400');
  const tableFor = (it) => (it.family === 'mono' ? mono : defect === 'wrong-weight' ? ui[400] : ui[it.weight]);

  // ---- estimator under test -------------------------------------------------------
  const estimate = (it, kern) => measure(tableFor(it), it.text, it.size, { kern, tabular: it.tabular });
  const est = {};
  for (const it of B.items) { est[it.id] = { kern: estimate(it, true), adv: estimate(it, false) }; if (defect === 'kern-on') est[it.id].adv = est[it.id].kern; }
  const covered = (it) => est[it.id].adv.approx === 0 && it.stress !== 'accents-nfd'; // raw NFD is reported separately: Relay emits NFC
  const items = B.items;

  const stat = (run, pick) => {
    const diffs = []; let worst = null;
    for (const it of items) {
      if (!covered(it) || !run.loaded?.[it.id]) continue;
      if (it.role === 'sweep' && run.cond !== 'loaded') continue;
      const e = pick(it);
      const d = run.loaded[it.id].adv - e;
      diffs.push(d);
      if (!worst || d > worst.d) worst = { id: it.id, d, est: e, browser: run.loaded[it.id].adv };
    }
    const over = diffs.filter((d) => d > 0);
    return { n: diffs.length, maxOver: round(Math.max(0, ...diffs)), maxUnder: round(Math.min(0, ...diffs)), p99: round(q(diffs.map(Math.abs), 0.99)), meanAbs: round(diffs.reduce((a, b) => a + Math.abs(b), 0) / (diffs.length || 1)), overCount: over.length, over005: diffs.filter((d) => d > 0.05).length, over05: diffs.filter((d) => d > 0.5).length, worst };
  };

  // ---- 1. server estimate vs browser, per run ----------------------------------------
  const runs = [];
  for (const r of B.runs) {
    if (r.error) { runs.push({ ...meta(r), error: r.error }); continue; }
    const variants = r.before ? { before: r.before, after: r.after } : { loaded: r.loaded };
    for (const [phase, loaded] of Object.entries(variants)) {
      const rr = { ...r, loaded };
      const k = r.kern === 'normal';
      runs.push({ ...meta(r), phase, fonts: r.fontStatus?.filter((f) => /loaded/.test(f)).length ?? null, version: r.version, vs_kern: stat(rr, (it) => est[it.id].kern.advance), vs_adv: stat(rr, (it) => est[it.id].adv.advance), expect: k ? 'kern' : 'adv' });
    }
  }
  function meta(r) { return { cond: r.cond, engine: r.engine, dpr: r.dpr, kern: r.kern, tr: r.tr ?? null, forced: r.forced ?? null, embed: r.embed ?? null, zoom: r.zoom ?? null }; }

  // ---- 2. margin from the measured error --------------------------------------------
  // Population: candidate font actually present (loaded / after swap / embedded svg), kerning off, advance-only estimate.
  const pop = runs.filter((r) => !r.error && r.kern === 'none' && ((r.cond === 'loaded') || (r.cond === 'zoom') || (r.cond === 'svgdoc' && r.embed) || (r.cond === 'before-after' && r.phase === 'after')));
  const maxOver = Math.max(...pop.map((r) => r.vs_adv.maxOver));
  const marginPx = Math.ceil(maxOver / 0.25) * 0.25 || 0.25;
  const popWorst = pop.map((r) => ({ ...r.vs_adv.worst, run: `${r.cond}/${r.engine}/dpr${r.dpr}/${r.tr ?? ''}${r.zoom ? '/zoom' + r.zoom : ''}${r.embed ? '/embed' : ''}` })).sort((a, b) => b.d - a.d)[0];

  // ---- 3. approximated code points (no table entry) ------------------------------------
  const approxItems = items.filter((it) => !covered(it) && it.role !== 'sweep').map((it) => {
    const row = { id: it.id, text: it.text, approx: est[it.id].adv.approx, est: round(est[it.id].adv.advance, 2) };
    for (const r of B.runs) if (r.cond === 'loaded' && r.kern === 'none' && r.dpr === 1 && r.tr === 'auto' && r.loaded?.[it.id]) row[r.engine] = round(r.loaded[it.id].adv, 2);
    return row;
  });

  const approxUnsafe = approxItems.filter((a) => a.id.split('|')[0] !== undefined && a.est < Math.max(a.chromium, a.webkit) - 0.02 && !B.items.find((i) => i.id === a.id && i.stress === 'accents-nfd')).map((a) => a.id);
  const nfdRaw = B.items.filter((i) => i.stress === 'accents-nfd').map((it) => ({ id: it.id, est: round(est[it.id].adv.advance, 2), browsers: Object.fromEntries(B.runs.filter((r) => r.cond === 'loaded' && r.kern === 'none' && r.dpr === 1 && r.tr === 'auto').map((r) => [r.engine, round(r.loaded[it.id].adv, 2)])) }));

  // ---- 4. fallback hazard: candidate estimate vs browser when font missing -------------
  const fallbackRuns = runs.filter((r) => !r.error && (r.cond === 'failed' || r.cond === 'system-only' || (r.cond === 'before-after' && r.phase === 'before') || (r.cond === 'svgdoc' && !r.embed))).map((r) => ({ cond: r.cond, phase: r.phase, engine: r.engine, dpr: r.dpr, maxOver: r.vs_adv.maxOver, maxUnder: r.vs_adv.maxUnder, over05: r.vs_adv.over05, n: r.vs_adv.n, meanAbs: r.vs_adv.meanAbs, worst: r.vs_adv.worst }));

  // ---- 5. conservative envelope for the system-stack option -----------------------------------
  const envelope = buildEnvelope();
  function buildEnvelope() {
    const map = { 400: ['arimo-400', 'roboto-400', 'noto-sans-400', 'dejavu-sans-400'], 500: ['arimo-500', 'roboto-500', 'noto-sans-500', 'dejavu-sans-400'], 600: ['arimo-600', 'roboto-600', 'noto-sans-600', 'dejavu-sans-700'] };
    const out = {};
    for (const [w, ids] of Object.entries(map)) {
      const tabs = ids.map(T);
      // Basic Latin, Latin-1 and general punctuation only: system faces disagree on rarer glyphs (SF's d-caron is 9.06 px at 13 px, the stand-ins give 8.3)
      const keys = Object.keys(tabs[0].adv).filter((cp) => (cp <= 0xff || (cp >= 0x2000 && cp <= 0x206f) || [0x20ac, 0x2122, 0x2212].includes(Number(cp))) && tabs.every((t) => cp in t.adv));
      const adv = {}, tnum = {};
      for (const cp of keys) adv[cp] = Math.max(...tabs.map((t) => t.adv[cp] / t.meta.upem));
      const advOut = Object.fromEntries(Object.entries(adv).map(([k, v]) => [k, v * 1000]));
      // real system faces measured in the browsers (San Francisco via system-ui, Helvetica Neue, Arial): not redistributable, but their widths are facts
      for (const c of B.cw ?? []) for (const [k, px] of Object.entries(c.widths)) { const [, ww, cp, size] = k.split('|'); if (ww === w && cp in advOut) advOut[cp] = Math.max(advOut[cp], (px / Number(size)) * 1000); }
      out[w] = { meta: { upem: 1000 }, adv: advOut, tnum: {}, tpairs: {}, pairs: {}, ink: {} };
    }
    return out;
  }
  const envEst = (it) => (it.family === 'mono' ? measure({ meta: { upem: 1000 }, adv: Object.fromEntries(Object.keys(mono.adv).map((k) => [k, 620])), tnum: {}, pairs: {}, tpairs: {}, ink: {} }, it.text, it.size, { kern: false }) : measure(envelope[it.weight], it.text, it.size, { kern: false }));
  const envRuns = [];
  for (const r of B.runs) {
    if (r.error || !['forced', 'system-only', 'failed'].includes(r.cond)) continue;
    const diffs = [], ratios = []; let worst = null;
    for (const it of items) {
      if (!r.loaded[it.id] || it.family === 'mono' && r.cond === 'forced') continue;
      const e = envEst(it); if (e.approx) continue;
      const d = r.loaded[it.id].adv - e.advance;
      diffs.push(d); if (it.stress !== 'ink-probe') ratios.push(e.advance / r.loaded[it.id].adv);
      if (!worst || d > worst.d) worst = { id: it.id, d: round(d), est: round(e.advance, 2), browser: round(r.loaded[it.id].adv, 2) };
    }
    envRuns.push({ cond: r.cond, engine: r.engine, forced: r.forced, maxOver: round(Math.max(0, ...diffs)), n: diffs.length, meanWaste: round(ratios.reduce((a, b) => a + b, 0) / ratios.length, 3), maxWaste: round(Math.max(...ratios), 3), minWaste: round(Math.min(...ratios), 3), worst });
  }
  // width of the envelope relative to the candidate (what the fallback option costs in box width)
  const rel = items.filter((it) => covered(it) && it.family === 'ui' && it.role !== 'sweep' && it.stress !== 'ink-probe' && !envEst(it).approx).map((it) => envEst(it).advance / est[it.id].adv.advance);
  const envVsCandidate = { mean: round(rel.reduce((a, b) => a + b, 0) / rel.length, 3), p95: round(q(rel, 0.95), 3), max: round(Math.max(...rel), 3), min: round(Math.min(...rel), 3) };

  // tight envelope: same construction without DejaVu Sans (Arial/Helvetica/Liberation, Roboto, Noto, SF-class faces)
  const tightMap = { 400: ['arimo-400', 'roboto-400', 'noto-sans-400'], 500: ['arimo-500', 'roboto-500', 'noto-sans-500'], 600: ['arimo-600', 'roboto-600', 'noto-sans-600'] };
  const tight = {};
  for (const [w, ids] of Object.entries(tightMap)) { const tabs = ids.map(T); const adv = {}; for (const cp of Object.keys(tabs[0].adv)) if (tabs.every((t) => cp in t.adv)) adv[cp] = Math.max(...tabs.map((t) => (t.adv[cp] / t.meta.upem) * 1000)); tight[w] = { meta: { upem: 1000 }, adv, tnum: {}, pairs: {}, tpairs: {}, ink: {} }; }
  const tightRuns = [];
  for (const r of B.runs) {
    if (r.error || !['forced', 'system-only'].includes(r.cond)) continue;
    const diffs = []; let worst = null;
    for (const it of items) {
      if (!r.loaded[it.id] || it.family === 'mono' || it.role === 'sweep') continue;
      const e = measure(tight[it.weight], it.text, it.size, { kern: false }); if (e.approx) continue;
      const d = r.loaded[it.id].adv - e.advance; diffs.push(d); if (!worst || d > worst.d) worst = { id: it.id, d: round(d, 2) };
    }
    tightRuns.push({ cond: r.cond, engine: r.engine, forced: r.forced, maxOver: round(Math.max(0, ...diffs)), n: diffs.length, over05: diffs.filter((d) => d > 0.5).length, worst });
  }
  const relTight = items.filter((it) => covered(it) && it.family === 'ui' && it.role !== 'sweep' && it.stress !== 'ink-probe' && !envEst(it).approx).map((it) => measure(tight[it.weight], it.text, it.size, { kern: false }).advance / est[it.id].adv.advance);
  const tightVsCandidate = { mean: round(relTight.reduce((a, b) => a + b, 0) / relTight.length, 3), p95: round(q(relTight, 0.95), 3), max: round(Math.max(...relTight), 3) };

  // size-adjust feasibility: scale a local fallback so it never overshoots the candidate estimate; how small does the text become?
  const sizeAdjust = {};
  for (const r of B.runs.filter((x) => x.cond === 'system-only' && x.engine === 'chromium' || (x.cond === 'forced' && x.engine === 'chromium' && ['Arial', 'Helvetica Neue', 'Roboto'].includes(x.forced)))) {
    const ratios = items.filter((it) => covered(it) && it.family === 'ui' && it.role !== 'sweep' && r.loaded[it.id]).map((it) => r.loaded[it.id].adv / est[it.id].adv.advance);
    sizeAdjust[r.forced ?? 'system-ui stack'] = { min: round(Math.min(...ratios), 3), p5: round(q(ratios, 0.05), 3), median: round(q(ratios, 0.5), 3), p95: round(q(ratios, 0.95), 3), max: round(Math.max(...ratios), 3), shrinkNeededToNeverOverflow: round(1 - 1 / Math.max(...ratios), 3) };
  }

  // identifier fit: how many mono characters fit a column
  const monoAdv = (mono.adv[97] / mono.meta.upem) * ROLES.id.size;
  const identifierFit = { monoAdvancePx: round(monoAdv, 3), charsAt: Object.fromEntries([['col288', 288 - 2 * PAD], ['col328', 328 - 2 * PAD], ['col180', 180 - 2 * PAD]].map(([k, w]) => [k, Math.floor(w / monoAdv)])), longest: ['order.events.v2.dead-letter-queue', 'idempotency-key-reconciliation-worker-eu-west-1'].map((t) => ({ t, chars: t.length, widthPx: round(measure(mono, t, ROLES.id.size, { kern: false }).advance + 2 * PAD, 1) })) };

  // ---- 6. ink overhang ----------------------------------------------------------------
  const inkRun = B.runs.find((r) => r.cond === 'loaded' && r.engine === 'chromium' && r.dpr === 1 && r.kern === 'none' && r.tr === 'auto');
  const ink = [];
  for (const it of items) {
    const b = inkRun.loaded[it.id]; if (!covered(it) || b.inkL == null) continue;
    const t = inkOverhang(tableFor(it), it.text, it.size);
    ink.push({ id: it.id, tableL: round(t.left), tableR: round(t.right), browserL: round(b.inkL), browserR: round(b.inkR) });
  }
  const probe = ink.filter((i) => i.id.split('|')[1].length === 1);
  const inkSummary = { probes: probe.length, tableVsBrowserMaxDiff: round(Math.max(...probe.flatMap((i) => [Math.abs(i.tableL - i.browserL), Math.abs(i.tableR - i.browserR)]))), probeMaxL: Math.max(...probe.map((i) => i.browserL)), probeMaxR: Math.max(...probe.map((i) => i.browserR)), probeWorstL: [...probe].sort((a, b) => b.browserL - a.browserL).slice(0, 3), probeWorstR: [...probe].sort((a, b) => b.browserR - a.browserR).slice(0, 3), maxL: Math.max(...ink.map((i) => i.browserL)), maxR: Math.max(...ink.map((i) => i.browserR)), maxDiff: round(Math.max(...ink.flatMap((i) => [Math.abs(i.tableL - i.browserL), Math.abs(i.tableR - i.browserR)]))), worstL: ink.sort((a, b) => b.browserL - a.browserL)[0], worstR: ink.sort((a, b) => b.browserR - a.browserR)[0] };

  // ---- 7. size linearity --------------------------------------------------------------
  const sweep = [];
  for (const r of B.runs.filter((x) => x.cond === 'loaded' && x.kern === 'none' && x.tr === 'auto')) {
    for (const it of items.filter((i) => i.role === 'sweep')) sweep.push({ engine: r.engine, dpr: r.dpr, size: it.size, d: r.loaded[it.id].adv - est[it.id].adv.advance });
  }
  const sweepSummary = { maxOver: round(Math.max(...sweep.map((s) => s.d))), bySize: Object.fromEntries([12, 13, 14, 15, 16, 24].map((s) => [s, round(Math.max(...sweep.filter((x) => x.size === s).map((x) => x.d)))])) };

  // ---- 8. boxes -----------------------------------------------------------------------
  const blocks = parseBlocks();
  const cand = (text, role) => measure(tableFor({ ...ROLES[role], text }), text, ROLES[role].size, { kern: false, tabular: !!ROLES[role].tabular }).advance + marginPx;
  const fb = (text, role) => envEst({ ...ROLES[role], text }).advance + marginPx;
  const nodes = [];
  const nodesFor = (b, stackFor = {}) => Object.values(b.nodes).filter((n) => n.name).map((n) => {
    const spec = nodeSpec(n, { degree: degrees(b)[n.id] ?? { in: 0, out: 0 }, stack: stackFor[n.id] ?? null });
    return { block: b.key, spec };
  });
  const stacks = { 'Examples/platform.md#1': { orders: '6 parts inside' }, 'Examples/platform.md#2': { payclient: '4 parts inside' } };
  for (const b of blocks) for (const { spec } of nodesFor(b, stacks[b.key])) {
    const row = { block: b.key, id: spec.id, name: spec.name, degreeIn: spec.degree.in, degreeOut: spec.degree.out, statuses: spec.statuses.length, owners: spec.owners.length, details: spec.details.length };
    for (const [tag, m] of [['cand', cand], ['fall', fb]]) {
      const mw = minWidth(spec, m), pw = preferredWidth(spec, m);
      const bx = boxAt(spec, pw, m);
      row[`${tag}Min`] = round(mw, 1); row[`${tag}Pref`] = pw; row[`${tag}H`] = bx.h; row[`${tag}Broke`] = bx.broke; row[`${tag}PortAxis`] = portWidth(spec);
    }
    nodes.push(row);
  }
  const portBinds = nodes.filter((n) => n.degreeIn + n.degreeOut > 0 && n.candPortAxis > n.candPref).map((n) => `${n.block}:${n.id}`);

  // ---- 9. phone interiors -------------------------------------------------------------
  const interior = (key, inside, outside) => {
    const b = blocks.find((x) => x.key === key);
    const deg = degrees(b);
    const specs = Object.values(b.nodes).filter((n) => n.name).map((n) => nodeSpec(n, { degree: deg[n.id] ?? { in: 0, out: 0 }, stack: key.endsWith('#2') && n.id === 'payclient' ? '4 parts inside' : null }));
    const res = {};
    for (const [tag, m] of [['candidate', cand], ['fallback', fb]]) {
      const rows = specs.map((s) => ({ id: s.id, name: s.name, inside: inside.includes(s.id), min: Math.ceil(minWidth(s, m)), pref: preferredWidth(s, m) }));
      const maxMin = Math.max(...rows.map((r) => r.min)), maxPref = Math.max(...rows.map((r) => r.pref));
      const sorted = [...rows].sort((a, b) => b.min - a.min);
      const two = (g) => sorted[0].min + sorted[1].min + g + 2 * FOCUS; // two widest nodes side by side
      const twoPref = (g) => [...rows].sort((a, b) => b.pref - a.pref).slice(0, 2).reduce((a, r) => a + r.pref, 0) + g + 2 * FOCUS;
      res[tag] = { nodes: rows, singleColumnMin: maxMin + 2 * FOCUS, singleColumnWithChannel: maxMin + 2 * FOCUS + 24, twoColumnMin: { gap16: Math.ceil(two(16)), gap24: Math.ceil(two(24)), gap32: Math.ceil(two(32)) }, twoColumnPref: { gap16: Math.ceil(twoPref(16)), gap24: Math.ceil(twoPref(24)) }, widest: sorted[0].name, secondWidest: sorted[1].name };
    }
    return res;
  };
  const phone = {
    orders: interior('Examples/platform.md#2', ['http', 'valid', 'price', 'payclient', 'writer', 'outbox'], ['gateway', 'db', 'events', 'payments']),
    paymentClient: interior('Examples/platform.md#3', ['req', 'keys', 'retry', 'breaker'], ['http', 'payments']),
    available: { w360_m16: 360 - 32, w360_m0: 360, w320_m16: 320 - 32, w320_m0: 320 },
  };

  // ---- 10. six mirrored rows --------------------------------------------------------
  const rows = mirroredRows().map((r) => ({ ...r, nameW: round(cand(r.name, 'name') - marginPx, 2), statusW: round(cand(r.status, 'status') - marginPx, 2), detailW: r.detail ? round(cand(r.detail, 'detail') - marginPx, 2) : 0 }));
  const rowKey = (r) => `${r.nameW}|${r.statusW}`;

  // ---- 11. payload ----------------------------------------------------------------------
  const sizes = {};
  const sz = (f) => fs.statSync(f).size;
  for (const def of [CANDIDATE, MONO]) for (const x of files(def, ['latin', 'latin-ext'])) if (fs.existsSync(x.file)) {
    const buf = fs.readFileSync(x.file);
    sizes[`${def.pkg}/${x.subset}-${x.weight}`] = { woff2: buf.length, brotli: zlib.brotliCompressSync(buf).length, base64: Math.ceil(buf.length / 3) * 4, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  }
  const adv = (t) => { const a = {}; for (const [cp, v] of Object.entries(t.adv)) a[cp] = v; return a; };
  const tbl = (id, withKern) => { const t = T(id); return JSON.stringify({ upem: t.meta.upem, adv: adv(t), tnum: t.tnum, ...(withKern ? { pairs: t.pairs, tpairs: t.tpairs } : {}) }); };
  const tables = {};
  for (const id of ['ui-400', 'ui-500', 'ui-600', 'mono-400']) for (const k of [false, true]) { const s = tbl(id, k); tables[`${id}${k ? '+kern' : ''}`] = { json: s.length, gzip: zlib.gzipSync(s).length, brotli: zlib.brotliCompressSync(s).length }; }

  // ---- 12. hb cross-check is run in verify-shaper.mjs ------------------------------------
  return { defect, margin: { maxOver, marginPx, popWorst, popRuns: pop.length }, runs, envelope, approxItems, approxUnsafe, nfdRaw, envUnder: Math.max(...envRuns.map((r) => r.maxOver)), fallbackRuns, envRuns, envVsCandidate, tightRuns, tightVsCandidate, sizeAdjust, identifierFit, ink: inkSummary, sweep: sweepSummary, nodes, portBinds, phone, rows, payload: { sizes, tables }, est, items, B, rowKeys: rows.map(rowKey) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = analyze();
  fs.mkdirSync(EVID, { recursive: true });
  const { est, items, B, ...summary } = r;
  fs.writeFileSync(path.join(EVID, 'summary.json'), JSON.stringify(summary, null, 1));
  // per-string table
  const cols = [];
  const key = (x) => `${x.cond}/${x.engine}/dpr${x.dpr}/kern-${x.kern}${x.tr && x.tr !== 'auto' ? '/' + x.tr : ''}${x.forced ? '/' + x.forced : ''}${x.embed !== undefined && x.embed !== null ? (x.embed ? '/embed' : '/noembed') : ''}`;
  for (const run of B.runs) if (!run.error) { if (run.before) { cols.push([key(run) + '/before', run.before]); cols.push([key(run) + '/after', run.after]); } else cols.push([key(run), run.loaded]); }
  const head = ['role', 'size', 'weight', 'family', 'text', 'est_adv', 'est_kern', 'approx_codepoints', ...cols.map((c) => c[0])];
  const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const lines = [head.map(esc).join(',')];
  for (const it of items) lines.push([it.role, it.size, it.weight, it.family, esc(it.text), round(est[it.id].adv.advance, 4), round(est[it.id].kern.advance, 4), est[it.id].adv.approx, ...cols.map((c) => (c[1][it.id] ? round(c[1][it.id].adv, 4) : ''))].join(','));
  fs.writeFileSync(path.join(EVID, 'per-string-advances.csv'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(EVID, 'nodes.csv'), [Object.keys(r.nodes[0]).join(','), ...r.nodes.map((n) => Object.values(n).map((v) => (typeof v === 'string' ? esc(v) : v)).join(','))].join('\n') + '\n');
  console.log(JSON.stringify({ margin: r.margin, envVsCandidate: r.envVsCandidate, ink: r.ink, sweep: r.sweep, portBinds: r.portBinds }, null, 1));
}
