// Playwright driver. Playwright is global (PLAYWRIGHT_ROOT=$(npm root -g)); it is not a dependency here.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CANDIDATE, MONO, STANDINS, SYSTEM_STACK, MONO_STACK } from './fonts.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NM = path.resolve(HERE, '../node_modules/@fontsource');
const require = createRequire(path.join(process.env.PLAYWRIGHT_ROOT ?? '', 'playwright/'));
export const pw = () => require('playwright');

export const UI_STACK = `"${CANDIDATE.family}", ${SYSTEM_STACK}`;
export const MONO_FAMILY = `"${MONO.family}", ${MONO_STACK}`;

/** @font-face rules for a fontsource package, urls rewritten to /f/<pkg>/<file>. woff2 only. */
export function faceCss(pkg, weights, { urlFor } = {}) {
  const out = [];
  for (const w of weights) {
    const p = path.join(NM, pkg, `${w}.css`);
    if (!fs.existsSync(p)) continue;
    // the per-weight css carries the unicode-range descriptors; keep latin and latin-ext only
    for (const block of fs.readFileSync(p, 'utf8').split(/(?=\/\* [\w-]+-\d+-normal \*\/)/)) {
      if (!new RegExp(`^/\\* ${pkg}-(latin|latin-ext)-${w}-normal \\*/`).test(block)) continue;
      const css = block.replace(/src:\s*url\(\.\/files\/([^)]+\.woff2)\)\s*format\('woff2'\)[^;]*;/g, (_, f) => `src: url(${urlFor ? urlFor(pkg, f) : `/f/${pkg}/${f}`}) format('woff2');`);
      out.push(css.replace(/font-display:\s*\w+;?/g, 'font-display: swap;'));
    }
  }
  return out.join('\n');
}
export const fontFile = (pkg, f) => fs.readFileSync(path.join(NM, pkg, 'files', f));

export const familyCss = (item, over) => over ?? (item.family === 'mono' ? MONO_FAMILY : UI_STACK);

/** Runs in the page: measure every item. */
const PAGE_MEASURE = `
window.relayMeasure = (items, opt) => {
  if (opt.zoom) document.documentElement.style.zoom = String(opt.zoom);
  const NS = 'http://www.w3.org/2000/svg';
  let svg = document.getElementById('m');
  if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.id = 'm'; svg.setAttribute('width', 10); svg.setAttribute('height', 10); (document.body || document.documentElement).append(svg); }
  const out = {};
  const ctx = opt.ink ? document.createElement('canvas').getContext('2d') : null;
  for (const it of items) {
    const fam = it.cssFamily;
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', 0); t.setAttribute('y', 20);
    t.style.cssText = 'white-space:pre;font-kerning:' + (opt.kern || 'normal') + ';font-variant-ligatures:none;font-family:' + fam + ';font-size:' + it.size + 'px;font-weight:' + it.weight + ';font-variant-numeric:' + (it.tabular ? 'tabular-nums' : 'normal') + ';text-rendering:' + (opt.tr || 'auto');
    t.textContent = it.text;
    svg.append(t);
    const r = { adv: t.getComputedTextLength(), bbox: t.getBBox().width };
    if (ctx) {
      ctx.font = it.weight + ' ' + it.size + 'px ' + fam;
      ctx.fontKerning = 'normal';
      const m = ctx.measureText(it.text);
      r.inkL = Math.max(0, m.actualBoundingBoxLeft); r.inkR = Math.max(0, m.actualBoundingBoxRight - m.width); r.cw = m.width;
    }
    out[it.id] = r;
    t.remove();
  }
  return out;
};`;

export function pageHtml({ css, fontsCss }) {
  return `<!doctype html><meta charset="utf-8"><style>${fontsCss}\n${css ?? ''}</style><body><script>${PAGE_MEASURE}</script></body>`;
}

const ORIGIN = 'http://relay.test';

/**
 * One measurement session.
 * mode: loaded | before-after | failed | none | forced
 * forced: force every item to one family list (used for stand-in fonts), loading its faces.
 */
export async function session({ engine, dpr = 1, mode, items, opt = {}, forced }) {
  const browser = await pw()[engine].launch(engine === 'firefox' && process.env.FIREFOX_EXE ? { executablePath: process.env.FIREFOX_EXE } : {});
  const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width: 800, height: 600 } });
  const page = await ctx.newPage();
  const hold = []; // pending font route releases
  const requests = [];
  await page.route(`${ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    requests.push(u.pathname);
    if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: pageHtml({ fontsCss: allFaces(forced) }) });
    const m = u.pathname.match(/^\/f\/([^/]+)\/(.+)$/);
    if (m) {
      if (mode === 'failed') return route.abort('failed');
      const body = fontFile(m[1], m[2]);
      if (mode === 'before-after') { await new Promise((r) => hold.push(r)); }
      return route.fulfill({ contentType: 'font/woff2', body });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto(`${ORIGIN}/`);
  const prepared = items.map((it) => ({ ...it, cssFamily: forced ? `"${forced}"` : familyCss(it) }));
  const res = {};
  const run = (tag) => page.evaluate(([i, o]) => window.relayMeasure(i, o), [prepared, opt]);
  if (mode === 'before-after') {
    await page.waitForTimeout(150);
    // force load to start: touch a face so requests are issued, but they stay held
    page.evaluate((fs) => fs.forEach(([f, t]) => document.fonts.load(f, t)), fontLoadList(prepared)).catch(() => {});
    await page.waitForTimeout(150);
    res.before = await run('before');
    res.statusBefore = await page.evaluate(() => document.fonts.status);
    hold.splice(0).forEach((r) => r());
    await page.evaluate(async (fs) => { await Promise.all(fs.map(([f, t]) => document.fonts.load(f, t))); await document.fonts.ready; }, fontLoadList(prepared));
    res.after = await run('after');
  } else {
    if (mode !== 'none') {
      await page.evaluate(async (fs) => { await Promise.allSettled(fs.map(([f, t]) => document.fonts.load(f, t))); await document.fonts.ready; }, fontLoadList(prepared));
    }
    res.loaded = await run('loaded');
  }
  res.fontStatus = await page.evaluate(() => [...document.fonts].map((f) => `${f.family}|${f.weight}|${f.status}`));
  res.requests = requests.length;
  res.userAgent = await page.evaluate(() => navigator.userAgent);
  res.version = browser.version();
  res.dpr = await page.evaluate(() => window.devicePixelRatio);
  await browser.close();
  return res;
}

// [font shorthand, text] pairs. load() with no text only fetches faces covering U+0020, so pass every character used.
function fontLoadList(items) {
  const byFont = new Map();
  for (const it of items) { const k = `${it.weight} ${it.size}px ${it.cssFamily}`; byFont.set(k, (byFont.get(k) ?? '') + it.text); }
  return [...byFont].map(([f, t]) => [f, [...new Set(t)].join('')]);
}

function allFaces(forced) {
  if (forced) {
    const def = [...STANDINS].find((s) => s.family === forced);
    return def ? faceCss(def.pkg, def.weights) : '';
  }
  return faceCss(CANDIDATE.pkg, CANDIDATE.weights) + faceCss(MONO.pkg, MONO.weights);
}

/** Standalone SVG document. embed: base64 fonts inside the file; otherwise no external resources and no fonts. */
export function standaloneSvg({ items, embed }) {
  let faces = '';
  if (embed) {
    const mk = (fam, pkg, w, sub, file) => `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/woff2;base64,${fontFile(pkg, file).toString('base64')}) format('woff2');unicode-range:${sub};}`;
    const ranges = JSON.parse(fs.readFileSync(path.join(NM, CANDIDATE.pkg, 'unicode.json'), 'utf8'));
    for (const [def, ws] of [[CANDIDATE, CANDIDATE.weights], [MONO, MONO.weights]]) {
      const r = JSON.parse(fs.readFileSync(path.join(NM, def.pkg, 'unicode.json'), 'utf8'));
      for (const w of ws) for (const sub of ['latin', 'latin-ext']) faces += mk(def.family, def.pkg, w, r[sub], `${def.pkg}-${sub}-${w}-normal.woff2`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><style>${faces}</style><script type="text/javascript"><![CDATA[${PAGE_MEASURE}]]></script></svg>`;
}

export async function svgDocSession({ engine, dpr = 1, items, embed, opt = {} }) {
  const browser = await pw()[engine].launch(engine === 'firefox' && process.env.FIREFOX_EXE ? { executablePath: process.env.FIREFOX_EXE } : {});
  const ctx = await browser.newContext({ deviceScaleFactor: dpr, viewport: { width: 800, height: 600 } });
  const page = await ctx.newPage();
  const external = [];
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(`${ORIGIN}/spec.svg`)) return route.fulfill({ contentType: 'image/svg+xml', body: standaloneSvg({ items, embed }) });
    external.push(u);
    return route.abort();
  });
  await page.goto(`${ORIGIN}/spec.svg`);
  const prepared = items.map((it) => ({ ...it, cssFamily: familyCss(it) }));
  if (embed) await page.evaluate(async (fs) => { await Promise.allSettled(fs.map(([f, t]) => document.fonts.load(f, t))); await document.fonts.ready; }, fontLoadList(prepared));
  const loaded = await page.evaluate(([i, o]) => window.relayMeasure(i, o), [prepared, opt]);
  const out = { loaded, externalRequests: external, version: browser.version(), dpr: await page.evaluate(() => window.devicePixelRatio) };
  await browser.close();
  return out;
}
