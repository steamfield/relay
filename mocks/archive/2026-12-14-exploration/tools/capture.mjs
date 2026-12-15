// Regenerates mocks/screenshots from the HTML boards and figure.html.
// usage: node mocks/tools/capture.mjs [only-substring]
// Needs Playwright with Chromium. Set PLAYWRIGHT_ROOT to a node_modules folder if it is not resolvable from here.
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';
import path from 'path';
import fs from 'fs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(process.env.PLAYWRIGHT_ROOT ? path.join(process.env.PLAYWRIGHT_ROOT, '/') : import.meta.url);
const { chromium } = require('playwright');
const only = process.argv[2];
const base = pathToFileURL(root).href;
const out = path.join(root, 'screenshots');

// One figure, cropped to the figure element. q is the figure.html query string.
const fig = (name, q, w, opt = {}) => ({ name: `figures/${name}.png`, url: `${base}/figure.html?${q}&w=${w}&page=bare&sticky=0`, vw: Math.max(w + 80, 400), vh: 900, sel: '.relay', ...opt });
// A real viewport: the page is not cropped, so sticky controls and cut-off content show as a reader gets them.
const vp = (name, q, w = 360, h = 640, opt = {}) => ({ name: `viewport/${name}.png`, url: `${base}/figure.html?${q}&page=phone&top=1`, vw: w, vh: h, ...opt });
// A hand-composed frame from comp.html, cropped to its drawing.
const comp = (name, d, skin, vw = 1200) => ({ name: `languages/${name}.png`, url: `${base}/comp.html?d=${d}&skin=${skin}`, vw, vh: 900, sel: 'svg' });
const board = (b) => ({ name: `boards/${b}.png`, url: `${base}/${b}.html`, vw: 1304, vh: 900, tall: true, scale: 1 });

const shots = [
  ...['index', '01-baselines', 'design-system', '03-rr', '04-foreman', '05-billing', '06-player', '07-compact', '08-motion', '09-system-design', '10-humans-and-agents', '11-visual-languages'].map(board),

  // round 2: visual languages, composed by hand
  comp('platform-switchboard-1120', 'platform', 'switchboard'), comp('platform-atlas-1120', 'platform', 'atlas'), comp('platform-blueprint-1120', 'platform', 'blueprint'),
  comp('foreman-held-switchboard', 'foreman', 'switchboard'), comp('rr-busy-switchboard', 'rr', 'switchboard'),
  comp('foreman-held-switchboard-360', 'foremanPhone', 'switchboard', 420), comp('inside-orders-switchboard', 'orders', 'switchboard'),
  comp('foreman-held-atlas', 'foreman', 'atlas'), comp('foreman-held-blueprint', 'foreman', 'blueprint'), comp('inside-payment-client-switchboard', 'payclient', 'switchboard'), comp('inside-orders-switchboard-360', 'ordersPhone', 'switchboard', 420), comp('inside-payment-client-switchboard-360', 'payclientPhone', 'switchboard', 420),
  // round 2: the quiet default embed and the phone focus view (working renderer)
  fig('quiet-checkout-680', 'scene=checkout&step=waiting', 680), fig('quiet-checkout-680-walkthrough-open', 'scene=checkout&step=waiting&more=1', 680),
  fig('quiet-foreman-held-1120', 'scene=foreman&step=held', 1120), fig('quiet-rr-busy-1120', 'scene=rr&step=busy', 1120),

  // plain graphs: the static default
  fig('checkout-plain-680-light', 'scene=checkoutPlain&chrome=0', 680),
  fig('checkout-plain-680-dark', 'scene=checkoutPlain&chrome=0&theme=dark', 680, { dark: true }),
  fig('checkout-plain-360-light', 'scene=checkoutPlain&chrome=0', 328),
  fig('billing-plain-520-light', 'scene=billingPlain&chrome=0', 520),
  fig('billing-plain-520-dark', 'scene=billingPlain&chrome=0&theme=dark', 520, { dark: true }),
  fig('billing-plain-360-light', 'scene=billingPlain&chrome=0', 328),
  fig('billing-long-labels-520', 'scene=billingLong&step=error&chrome=0', 520),
  fig('billing-long-labels-360', 'scene=billingLong&step=error&chrome=0', 328),
  fig('rr-plain-1120-light', 'scene=rrPlain&chrome=0', 1120),
  fig('foreman-plain-1120-light', 'scene=foremanPlain&chrome=0', 1120),

  // checkout story
  fig('checkout-waiting-680-poster', 'scene=checkout&step=waiting', 680),

  // rr, scenario A
  fig('rr-busy-1120-light', 'scene=rr&step=busy', 1120),
  fig('rr-busy-1120-dark', 'scene=rr&step=busy&theme=dark', 1120, { dark: true }),
  fig('rr-busy-1120-gray', 'scene=rr&step=busy&gray=1', 1120),
  fig('rr-busy-720-light', 'scene=rr&step=busy', 720),
  fig('rr-busy-360-light', 'scene=rr&step=busy', 328),
  fig('rr-busy-320-light', 'scene=rr&step=busy', 288),
  fig('rr-t0350-three-in-flight', 'scene=rr&t=350&mode=paused', 1120),
  fig('rr-t3200-task-done-host-held', 'scene=rr&t=3200&mode=paused', 1120),
  fig('rr-t7700-locks-cleared', 'scene=rr&t=7700&mode=paused', 1120),
  fig('rr-t9900-results-returned', 'scene=rr&t=9900&mode=paused', 1120),
  fig('rr-t14450-probe-in-flight', 'scene=rr&t=14450&mode=paused', 1120),
  fig('rr-t14800-refused-second-probe', 'scene=rr&t=14800&mode=paused', 1120),
  fig('rr-t15500-accepted-m1-linux', 'scene=rr&t=15500&mode=paused', 1120),
  fig('rr-arrive-1120-final', 'scene=rr&step=arrive&mode=complete', 1120),
  fig('rr-long-labels-1120', 'scene=rrLong&step=busy', 1120),
  fig('rr-long-labels-360', 'scene=rrLong&step=busy', 328),

  // Foreman, scenario B
  fig('foreman-held-1120-light', 'scene=foreman&step=held', 1120),
  fig('foreman-held-1120-dark', 'scene=foreman&step=held&theme=dark', 1120, { dark: true }),
  fig('foreman-held-1120-gray', 'scene=foreman&step=held&gray=1', 1120),
  fig('foreman-held-720-light', 'scene=foreman&step=held', 720),
  fig('foreman-held-360-light', 'scene=foreman&step=held', 328),
  fig('foreman-held-320-light', 'scene=foreman&step=held', 288),
  fig('foreman-t3550-dispatch-in-flight', 'scene=foreman&t=3550&mode=paused', 1120),
  fig('foreman-t7100-first-hop-landed', 'scene=foreman&t=7100&mode=paused', 1120),
  fig('foreman-t7800-question-held', 'scene=foreman&t=7800&mode=paused', 1120),
  fig('foreman-t11600-answer-at-daemon', 'scene=foreman&t=11600&mode=paused', 1120),
  fig('foreman-t12300-worker-resumed', 'scene=foreman&t=12300&mode=paused', 1120),

  // billing, scenario C
  fig('billing-error-1120-light', 'scene=billing&step=error', 1120),
  fig('billing-error-1120-dark', 'scene=billing&step=error&theme=dark', 1120, { dark: true }),
  fig('billing-error-360-light', 'scene=billing&step=error', 328),
  fig('billing-t7100-stored-beside-refused', 'scene=billing&t=7100&mode=paused', 1120),
  fig('billing-retry-1120', 'scene=billing&step=retry&mode=complete', 1120),
  fig('billing-failed-1120-light', 'scene=billingFailed&step=error', 1120),
  fig('billing-failed-1120-gray', 'scene=billingFailed&step=error&gray=1', 1120),

  // general system-design scenes: nothing here comes from rr or Foreman
  fig('cache-plain-1120-light', 'scene=cachePlain&chrome=0', 1120),
  fig('cache-plain-360-light', 'scene=cachePlain&chrome=0', 328),
  fig('cache-miss-1120-light', 'scene=cache&step=miss', 1120),
  fig('cache-miss-1120-dark', 'scene=cache&step=miss&theme=dark', 1120, { dark: true }),
  fig('cache-miss-360-light', 'scene=cache&step=miss', 328),
  fig('cache-hit-1120-final', 'scene=cache&step=hit&mode=complete', 1120),
  fig('events-plain-1120-light', 'scene=eventsPlain&chrome=0', 1120),
  fig('events-refused-1120-light', 'scene=events&step=refused', 1120),
  fig('events-refused-1120-gray', 'scene=events&step=refused&gray=1', 1120),
  fig('events-dead-1120-final', 'scene=events&step=dead&mode=complete', 1120),
  fig('events-refused-360-light', 'scene=events&step=refused', 328),
  fig('shop-engineer-1120-light', 'scene=shop&o=TB', 1120),
  fig('shop-plain-key-1120-light', 'scene=shop&plain=1&key=1&o=TB', 1120),
  fig('shop-paid-walkthrough-1120-light', 'scene=shopPaid&plain=1&o=TB', 1120),
  fig('shop-declined-walkthrough-1120-light', 'scene=shopDeclined&plain=1&o=TB', 1120),
  fig('shop-declined-walkthrough-1120-final', 'scene=shopDeclined&plain=1&o=TB&step=night&mode=complete', 1120),
  fig('shop-declined-walkthrough-360-scroll-fallback', 'scene=shopDeclined&plain=1', 328),
  fig('shop-proposal-round1-1120-light', 'scene=shopProposal&plain=1&key=1&proposal=1&facts=1&o=TB', 1120),
  fig('shop-proposal-round1-1120-gray', 'scene=shopProposal&plain=1&proposal=1&gray=1&o=TB', 1120),
  fig('shop-proposal-round1-1120-dark', 'scene=shopProposal&plain=1&proposal=1&theme=dark&o=TB', 1120, { dark: true }),
  fig('shop-proposal-round1-engineer-1120-light', 'scene=shopProposal&proposal=1&o=TB', 1120),
  fig('shop-revised-round2-1120-light', 'scene=shopRevised&plain=1&proposal=1&facts=1&o=TB', 1120),
  fig('shop-focus-360-light', 'scene=shopFocus&plain=1&proposal=1', 328),
  fig('platform-plain-1120-light', 'scene=platform&chrome=0', 1120),
  fig('platform-plain-360-light', 'scene=platform&chrome=0', 328),
  fig('failover-plain-720-light', 'scene=failoverPlain&chrome=0', 720),
  fig('failover-drain-1120-light', 'scene=failover&step=drain', 1120),
  fig('failover-drain-360-light', 'scene=failover&step=drain', 328),
  fig('failover-recover-1120-final', 'scene=failover&step=recover&mode=complete', 1120),

  // player states (Foreman)
  fig('player-preview', 'scene=foreman&expanded=1&step=held&mode=preview', 1120),
  fig('player-playing', 'scene=foreman&expanded=1&t=6750&mode=playing', 1120),
  fig('player-paused', 'scene=foreman&expanded=1&t=7450&mode=paused', 1120),
  fig('player-step-selected-focus', 'scene=foreman&expanded=1&step=assign&mode=selected&focus=assign', 1120),
  fig('player-complete-replay', 'scene=foreman&expanded=1&step=resume&mode=complete', 1120),
  fig('player-reduced-motion', 'scene=foreman&expanded=1&step=held&mode=reduced', 1120, { rm: true }),
  fig('player-no-scripts-print', 'scene=foreman&expanded=1&step=held&mode=noscript', 720),
  fig('player-transcript-open', 'scene=foreman&expanded=1&step=held&mode=paused&transcript=open', 1120),

  // true 360 x 640 viewports, figure at the top, nothing scrolled unless named "bottom"
  vp('rr-busy-360x640-top', 'scene=rr&step=busy'),
  vp('rr-busy-360x640-top-dark', 'scene=rr&step=busy&theme=dark', 360, 640, { dark: true }),
  vp('rr-busy-320x640-top', 'scene=rr&step=busy', 320),
  vp('foreman-held-360x640-top', 'scene=foreman&step=held'),
  vp('foreman-held-320x640-top', 'scene=foreman&step=held', 320),
  vp('billing-error-360x640-top', 'scene=billing&step=error'),
  vp('cache-miss-360x640-top', 'scene=cache&step=miss'),
  vp('failover-drain-360x640-top', 'scene=failover&step=drain'),
];

// A full run rebuilds the folder from nothing, so a frame that was renamed or retired cannot linger as a stale image.
if (!only) fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
let bad = 0;
for (const s of shots) {
  if (only && !s.name.includes(only)) continue;
  const ctx = await browser.newContext({ viewport: { width: s.vw, height: s.vh }, deviceScaleFactor: s.scale ?? 2, colorScheme: s.dark ? 'dark' : 'light', reducedMotion: s.rm ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(s.url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const file = path.join(out, s.name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (s.tall) {
    // Grow the viewport to the page height so embedded 360 x 640 iframes paint; a plain full-page capture leaves them blank.
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: s.vw, height: Math.min(h, 16000) });
    await page.waitForTimeout(700);
    await page.screenshot({ path: file, fullPage: true });
  } else if (s.sel) await page.locator(s.sel).first().screenshot({ path: file });
  else await page.screenshot({ path: file });
  if (errs.length) { bad++; console.log('ERROR', s.name, errs.join(' | ')); } else console.log('ok', s.name);
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
