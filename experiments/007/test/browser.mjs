// Browser trials against the real harness page. Mocked clock for playback, real timers for
// entrances. Exits non-zero if any check fails. Output dir comes from RELAY_OUT.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { startServer } from './server.mjs';

const OUT = process.env.RELAY_OUT;
const SHOTS = process.env.RELAY_SHOTS === '1';
if (OUT) fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });

const checks = [];
const traces = {};
const measures = {};
let trial = '';
const check = (name, ok, detail) => { checks.push({ trial, name, pass: !!ok, detail: ok ? undefined : detail }); if (!ok) console.log(`  FAIL [${trial}] ${name}`, detail ?? ''); };
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), { got: a, want: b });

const { server, origin } = await startServer();
const browser = await chromium.launch();

async function open(doc, { w = 680, h = 800, manual = true, reduced = false, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: reduced ? 'reduce' : 'no-preference', hasTouch: touch });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`${origin}/web/index.html?doc=${encodeURIComponent(doc)}${manual ? '&manual=1' : ''}`);
  await page.waitForFunction(() => window.__relay?.reader);
  return { page, ctx, errs };
}
const facts = (page) => page.evaluate(() => window.__relay.facts());
const settled = (page) => page.waitForFunction(() => !window.__relay.reader.nav.entering);
const click = async (page, control) => { await page.click(`[data-control="${control}"]`); };
const clickSettle = async (page, control) => { await click(page, control); await settled(page); await page.waitForTimeout(60); };
const rect = async (page, sel) => page.locator(sel).first().boundingBox();
const shot = async (page, name) => { if (OUT && SHOTS) await page.screenshot({ path: path.join(OUT, 'shots', `${name}.png`) }); };
const step = async (page, key, label) => {
  const f = await facts(page);
  const rec = { step: label, current: f.current, path: f.crumbs.join(' › '), stack: f.nav.stack, entering: f.entering, caption: f.playerCaption, buttons: f.player, transfers: f.transfers, views: f.nav.views, active: f.active, headingFocused: f.activeIsHeading, back: f.backVisible ? f.backLabel : null };
  (traces[key] ||= []).push(rec);
  return { ...f, ...rec };
};

// ---------------------------------------------------------------------------------
trial = 'one-model';
for (const [doc, wantCounts] of [['platform', { shop: 23, 'shop.orders': 6, 'shop.orders.payclient': 4 }], ['shop', { shop: 4, 'shop.payments': 2, 'shop.payments.retry': 2, 'shop.orders': 3 }]]) {
  const { page, ctx, errs } = await open(doc, { w: 1120, h: 900 });
  const f0 = await facts(page);
  const views = f0.model.views;
  eq(`${doc}: model counts`, Object.fromEntries(views.map((v) => [v.path, v.count])), wantCounts);
  const visited = [];
  for (const v of views) {
    await click(page, `outline:${v.path}`); await settled(page); await page.waitForTimeout(40);
    const f = await facts(page);
    visited.push(v.path);
    const model = (await page.evaluate((p) => { const m = window.__relay.reader.model; const x = m.byPath.get(p); return { crumbs: [], locals: x.locals.size, boundary: x.boundary.size, title: x.title }; }, v.path));
    check(`${doc} ${v.path}: heading is the model title`, f.heading === model.title, { got: f.heading, want: model.title });
    check(`${doc} ${v.path}: drawn interior parts equal the model count`, f.nodes.filter((n) => !n.boundary).length === model.locals, { got: f.nodes.filter((n) => !n.boundary).length, want: model.locals });
    check(`${doc} ${v.path}: dashed outside parts equal the model`, f.nodes.filter((n) => n.boundary).length === model.boundary, { got: f.nodes.filter((n) => n.boundary).length, want: model.boundary });
    check(`${doc} ${v.path}: outline marks exactly this view`, f.outline.filter((o) => o.current).map((o) => o.control).join() === `outline:${v.path}`, f.outline);
    if (doc === 'platform') check(`platform ${v.path}: all-static level has no player`, f.player.length === 0 && f.playerCaption === null, f.player);
    check(`${doc} ${v.path}: last crumb is the heading`, f.crumbs.at(-1) === model.title, f.crumbs);
    for (const n of f.nodes.filter((x) => x.opens)) {
      const child = await page.evaluate(([p, id]) => { const m = window.__relay.reader.model; const c = m.byPath.get(p).children.map((k) => m.byPath.get(k)).find((k) => k.id === id); return c ? c.locals.size : null; }, [v.path, n.id]);
      check(`${doc} ${v.path}: cue on ${n.id} shows the child's count`, n.badge === `${child} inside`, { badge: n.badge, child });
    }
  }
  if (doc === 'platform') {
    await click(page, 'outline:shop'); await settled(page);
    const f = await facts(page);
    eq('platform root draws 23 interior parts', f.nodes.filter((n) => !n.boundary).length, 23);
    check('platform root: only the Orders service plate opens (db "Orders" store does not)', f.nodes.filter((n) => n.opens).map((n) => n.id).join() === 'orders', f.nodes.filter((n) => n.opens));
    const names = f.nodes.filter((n) => n.id === 'orders' || n.id === 'db').map((n) => n.name);
    check('platform: the Orders service plate has a distinct accessible name', names[0] && /Orders \(service, Kotlin\)/.test(names[0]), names);
  }
  check(`${doc}: no page errors`, errs.length === 0, errs);
  await ctx.close();
}
{ // group header variant
  const { page, ctx } = await open('platform+group', { w: 1120, h: 900 });
  const f = await facts(page);
  check('group header with an interior is a button', f.groups.some((g) => g.opens && /Services · 4 inside/.test(g.text)), f.groups);
  check('member Orders keeps its own plate', f.nodes.some((n) => n.id === 'orders' && n.opens), f.nodes.map((n) => n.id));
  await click(page, 'node:services'); await settled(page);
  const g = await facts(page);
  eq('group view heading and path', [g.heading, g.crumbs.join('|')], ['Services', 'Shop platform|Services']);
  eq('group view: 4 interior, 9 dashed', [g.nodes.filter((n) => !n.boundary).length, g.nodes.filter((n) => n.boundary).length], [4, 9]);
  await shot(page, 'group-header-view-1120');
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'entry-and-return';
{ // article width, closed outline, enter through the diagram
  const { page, ctx } = await open('shop', { w: 680 });
  let f = await facts(page);
  check('article: outline closed by default', !f.outlineOpen && f.mode === 'closed', f);
  check('article: Back absent at the root', !f.backVisible, f.backVisible);
  await shot(page, 'article-root-680');
  await click(page, 'node:payments');
  const during = await facts(page);
  check('entrance is in flight right after the click', during.entering === true);
  await settled(page); await page.waitForTimeout(80);
  f = await facts(page);
  check('diagram entry: heading is the new name and holds focus', f.heading === 'Payments' && f.activeIsHeading, { h: f.heading, a: f.active });
  check('diagram entry: path reads Shop › Payments', f.crumbs.join('|') === 'Shop|Payments', f.crumbs);
  check('diagram entry: Back names the parent', f.backLabel === 'Back to Shop', f.backLabel);
  eq('announced once', await page.evaluate(() => window.__relay.announcements), ['Payments, inside Shop']);
  check('static interior has no player', f.player.length === 0);
  check('Payments boundary neighbors dashed', f.nodes.filter((n) => n.boundary).length === 2);
  await shot(page, 'article-payments-680');
  await click(page, 'back'); await page.waitForTimeout(60);
  f = await facts(page);
  check('Back returns focus to the originating plate', f.active === 'node:payments', f.active);
  check('Back lands on Shop', f.current === 'shop' && !f.backVisible);
  await ctx.close();
}
{ // article width, enter through the closed outline
  const { page, ctx } = await open('shop', { w: 680 });
  await click(page, 'explore-toggle');
  let f = await facts(page);
  check('outline opens inline and takes focus at the current entry', f.outlineOpen && f.active === 'outline:shop', { open: f.outlineOpen, a: f.active });
  await shot(page, 'article-outline-open-680');
  await page.keyboard.press('Escape');
  f = await facts(page);
  check('Escape dismisses and focus returns to Explore system', !f.outlineOpen && f.active === 'explore-toggle', { open: f.outlineOpen, a: f.active });
  await click(page, 'explore-toggle');
  await click(page, 'outline:shop.orders'); await settled(page); await page.waitForTimeout(80);
  f = await facts(page);
  check('outline entry: closes the outline and focuses the new heading', !f.outlineOpen && f.activeIsHeading && f.heading === 'Orders', { open: f.outlineOpen, a: f.active, h: f.heading });
  await click(page, 'back'); await page.waitForTimeout(60);
  f = await facts(page);
  check('Back after outline entry returns focus to Explore system (the plate was not used)', f.active === 'explore-toggle', f.active);
  await ctx.close();
}
{ // wide editor, persistent outline
  const { page, ctx } = await open('shop', { w: 1120 });
  let f = await facts(page);
  check('wide: outline persistent, no Explore toggle needed', f.mode === 'persistent' && f.outlineOpen && await page.locator('[data-control="explore-toggle"]').isHidden());
  await click(page, 'outline:shop.orders'); await settled(page); await page.waitForTimeout(80);
  f = await facts(page);
  check('wide: focus stays on the activated outline entry, which is now current', f.active === 'outline:shop.orders' && f.outline.find((o) => o.control === 'outline:shop.orders').current, f.active);
  await shot(page, 'wide-orders-1120');
  eq('wide: outline stays open and in sync', f.outline.filter((o) => o.current).map((o) => o.control), ['outline:shop.orders']);
  await click(page, 'back'); await page.waitForTimeout(60);
  f = await facts(page);
  check('wide: Back focuses the entry that was used', f.active === 'outline:shop.orders', f.active);
  const art = await (async () => { const c2 = await browser.newContext({ viewport: { width: 680, height: 800 } }); const p2 = await c2.newPage(); await p2.goto(`${origin}/web/index.html?doc=platform&manual=1`); await p2.waitForFunction(() => window.__relay?.reader); const closed = await rect(p2, '.canvas'); await p2.click('[data-control="explore-toggle"]'); const open = await rect(p2, '.canvas'); await c2.close(); return { closedTop: Math.round(closed.y), openTop: Math.round(open.y) }; })();
  const wide = await (async () => { const c2 = await browser.newContext({ viewport: { width: 1120, height: 900 } }); const p2 = await c2.newPage(); await p2.goto(`${origin}/web/index.html?doc=platform&manual=1`); await p2.waitForFunction(() => window.__relay?.reader); const r = await rect(p2, '.canvas'); const o = await rect(p2, '.outline'); await c2.close(); return { canvasTop: Math.round(r.y), canvasLeft: Math.round(r.x), outlineWidth: Math.round(o.width) }; })();
  measures.outlineLayout = { articlePlatform680: art, widePlatform1120: wide };
  check('article: opening the outline pushes the figure down; wide keeps it beside the figure', art.openTop > art.closedTop && wide.canvasLeft > 200, measures.outlineLayout);
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'phone-360x640';
{
  const { page, ctx } = await open('platform', { w: 360, h: 640, touch: true });
  let f = await facts(page);
  check('phone: sheet outline mode, closed', f.mode === 'sheet' && !f.outlineOpen);
  const toggleTop = await rect(page, '[data-control="explore-toggle"]');
  check('phone, dense 23-part root: Explore reachable without scrolling', toggleTop && toggleTop.y >= 0 && toggleTop.y + toggleTop.height <= 640, toggleTop);
  const canvas = await rect(page, '.canvas');
  measures.phoneRoot23 = { canvasHeight: Math.round(canvas.height), viewport: 640 };
  await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(50);
  const toggleScrolled = await rect(page, '[data-control="explore-toggle"]');
  check('phone, dense root, scrolled down: Explore stays reachable (sticky bar)', toggleScrolled && toggleScrolled.y >= 0 && toggleScrolled.y < 120, toggleScrolled);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'phone-platform-root-360');
  // open outline sheet
  await page.tap('[data-control="explore-toggle"]');
  f = await facts(page);
  check('phone: sheet opens', f.outlineOpen);
  const back0 = await rect(page, '.bar'), sheet = await rect(page, '.outline');
  check('phone: bar stays visible above the sheet', back0.y >= 0 && sheet.y >= back0.y + back0.height - 2, { bar: back0, sheet });
  // focus trap
  const stops = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); stops.push((await facts(page)).active); }
  check('phone: Tab stays inside the sheet', stops.every((s) => /^(outline|disc|outline-close)/.test(s)), stops);
  await page.keyboard.press('Escape');
  f = await facts(page);
  check('phone: Escape closes the sheet, focus returns to Explore', !f.outlineOpen && f.active === 'explore-toggle', { a: f.active });
  await page.tap('[data-control="explore-toggle"]');
  await page.tap('[data-control="disc:shop.orders"]');
  f = await facts(page);
  check('phone: disclosure expands only, no navigation', f.current === 'shop' && f.outlineOpen && f.outline.some((o) => o.control === 'outline:shop.orders.payclient'), f.outline);
  await page.tap('[data-control="outline:shop.orders.payclient"]'); await settled(page); await page.waitForTimeout(80);
  f = await facts(page);
  check('phone: deep jump from the sheet lands in Payment client, sheet closed, heading focused', f.current === 'shop.orders.payclient' && !f.outlineOpen && f.activeIsHeading, { c: f.current, o: f.outlineOpen, a: f.active });
  const b = await rect(page, '[data-control="back"]'), hd = await rect(page, '#heading'), cv = await rect(page, '.canvas'), n1 = await rect(page, '.node');
  check('phone: Back, current name and the start of the child are all within 640 px', b && b.y + b.height <= 640 && hd.y + hd.height <= 640 && n1.y + n1.height <= 640, { back: b, heading: hd, firstNode: n1 });
  check('phone: bar does not overlap the child', (await rect(page, '.bar')).y + (await rect(page, '.bar')).height <= cv.y + 1, { bar: await rect(page, '.bar'), canvas: cv });
  eq('phone: folded path keeps the nearest ancestor and the current name', f.crumbs.map((c) => c.replace(/\s+/g, '')), ['…', 'Orders', 'Paymentclient']);
  measures.phonePayclient = { back: b, heading: hd, canvasTop: Math.round(cv.y), canvasHeight: Math.round(cv.height), firstNodeBottom: Math.round(n1.y + n1.height) };
  await shot(page, 'phone-payclient-360');
  await page.tap('[data-control="crumb-fold"]');
  f = await facts(page);
  check('phone: folded path control opens the outline', f.outlineOpen);
  await shot(page, 'phone-outline-sheet-360');
  await page.keyboard.press('Escape');
  await ctx.close();
}
for (const doc of ['platform', 'shop']) { // no sideways scroll at 360 in every view
  const { page, ctx } = await open(doc, { w: 360, h: 640 });
  const paths = (await facts(page)).model.views.map((v) => v.path);
  const widths = {};
  for (const p of paths) {
    await click(page, 'explore-toggle').catch(() => {});
    if (!(await facts(page)).outlineOpen) await click(page, 'explore-toggle');
    await click(page, `outline:${p}`);
    await settled(page); await page.waitForTimeout(40);
    const f = await facts(page);
    widths[p] = f.scroll;
    check(`${doc} ${p} at 360: no sideways scroll`, f.scroll.sw <= f.scroll.cw, f.scroll);
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'keyboard';
{
  const { page, ctx } = await open('shop', { w: 680 });
  const stops = [];
  const tabTo = async (pred, max = 25) => { for (let i = 0; i < max; i++) { await page.keyboard.press('Tab'); const a = (await facts(page)).active; stops.push(a); if (pred(a)) return true; } return false; };
  check('Tab reaches Payments plate', await tabTo((a) => a === 'node:payments'), stops);
  await page.keyboard.press('Enter'); await settled(page); await page.waitForTimeout(80);
  let f = await facts(page);
  check('Enter on the plate enters; heading focused', f.current === 'shop.payments' && f.activeIsHeading, { c: f.current, a: f.active });
  check('Tab from the heading reaches the Retries plate', await tabTo((a) => a === 'node:retry'), stops);
  await page.keyboard.press('Space'); await settled(page); await page.waitForTimeout(80);
  f = await facts(page);
  check('Space on the plate enters Retries', f.current === 'shop.payments.retry' && f.activeIsHeading, { c: f.current, a: f.active });
  eq('keyboard: Retries shows no plate on its worker', f.nodes.filter((n) => n.opens).length, 0);
  // Back by keyboard: shift-tab to Back
  check('Shift+Tab reaches Back', await (async () => { for (let i = 0; i < 12; i++) { await page.keyboard.press('Shift+Tab'); const a = (await facts(page)).active; stops.push(a); if (a === 'back') return true; } return false; })(), stops);
  await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  f = await facts(page);
  check('Back by keyboard returns focus to the Retries plate in Payments', f.current === 'shop.payments' && f.active === 'node:retry', { c: f.current, a: f.active });
  // outline by keyboard
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Shift+Tab'); if ((await facts(page)).active === 'explore-toggle') break; }
  await page.keyboard.press('Enter');
  f = await facts(page);
  check('Enter on Explore opens the outline at the current entry', f.outlineOpen && f.active === 'outline:shop.payments', f.active);
  const before = (await facts(page)).current;
  await page.keyboard.press('Shift+Tab'); // disclosure of Payments
  const disc = (await facts(page)).active;
  await page.keyboard.press('Enter');
  f = await facts(page);
  check('disclosure button toggles without navigating', disc === 'disc:shop.payments' && f.current === before && !f.outline.some((o) => o.control === 'outline:shop.payments.retry'), { disc, cur: f.current, o: f.outline.map((x) => x.control) });
  await page.keyboard.press('Enter');
  f = await facts(page);
  check('disclosure toggles back open', f.outline.some((o) => o.control === 'outline:shop.payments.retry'));
  traces.keyboardStops = stops;
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'return-traces';
{
  const { page, ctx, errs } = await open('shop', { w: 680 });
  await step(page, 'root350', 'poster');
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(350));
  let f = await step(page, 'root350', 'play, 350 ms');
  check('root transfer is halfway at 350 ms', f.transfers.length === 1 && f.transfers[0].id === 'orders>payments' && f.transfers[0].fraction === '0.50', f.transfers);
  await shot(page, 'trace-root-350');
  await clickSettle(page, 'node:payments'); f = await step(page, 'root350', 'enter Payments (static)');
  check('static Payments: Shop is frozen, no player', f.player.length === 0 && f.views.shop === 'paused@350', { p: f.player, v: f.views });
  await page.evaluate(() => window.__relay.advance(5000));
  f = await step(page, 'root350', 'time passes in Payments (nothing plays)');
  check('time passing in a static child moves nothing', f.views.shop === 'paused@350');
  await clickSettle(page, 'node:retry'); f = await step(page, 'root350', 'enter Retries');
  check('Retries opens on its own poster', /^Preview · Step 1 of 2/.test(f.caption) && f.buttons.includes('Play from start'), { c: f.caption, b: f.buttons });
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(1000));
  f = await step(page, 'root350', 'Retries playing 1000 ms');
  check('focus stays on the primary control when Play becomes Pause', f.active === 'primary' && f.buttons[0] === 'Pause', { a: f.active, b: f.buttons });
  await page.evaluate(() => window.__relay.advance(6000));
  f = await step(page, 'root350', 'Retries played to completion');
  check('focus stays on the primary control at completion (Pause becomes Replay)', f.active === 'primary' && f.buttons[0] === 'Replay', { a: f.active, b: f.buttons });
  check('Retries completes, parent unchanged', f.views['shop.payments.retry'] === 'done@6400' && f.views.shop === 'paused@350' && f.buttons.includes('Replay'), f.views);
  await shot(page, 'trace-retries-done');
  await click(page, 'explore-toggle'); await clickSettle(page, 'outline:shop.orders'); f = await step(page, 'root350', 'jump to sibling Orders via outline');
  check('sibling jump lands on Orders, path is Shop › Orders', f.current === 'shop.orders' && f.crumbs.join('|') === 'Shop|Orders', f.crumbs);
  await click(page, 'back'); await page.waitForTimeout(60); f = await step(page, 'root350', 'Back (retraces to Retries)');
  check('Back retraces to Retries, finished and not restarted', f.current === 'shop.payments.retry' && f.views['shop.payments.retry'] === 'done@6400' && f.active === 'explore-toggle', { c: f.current, v: f.views, a: f.active });
  await page.evaluate(() => window.__relay.advance(2000));
  f = await step(page, 'root350', 'time passes after returning');
  check('no automatic restart in Retries', f.views['shop.payments.retry'] === 'done@6400');
  await click(page, 'back'); await page.waitForTimeout(60); f = await step(page, 'root350', 'Back (to Payments)');
  check('Back to Payments focuses the Retries plate', f.current === 'shop.payments' && f.active === 'node:retry', f.active);
  await click(page, 'back'); await page.waitForTimeout(60); f = await step(page, 'root350', 'Back (to Shop)');
  check('Shop restored paused at 350 ms with the transfer halfway', f.current === 'shop' && f.views.shop === 'paused@350' && f.transfers[0]?.fraction === '0.50' && f.buttons.includes('Continue') && f.active === 'node:payments', { v: f.views, t: f.transfers, b: f.buttons, a: f.active });
  await shot(page, 'trace-root-restored');
  await page.evaluate(() => window.__relay.advance(1000));
  f = await step(page, 'root350', 'time passes in Shop while paused');
  check('returning never resumed Shop', f.views.shop === 'paused@350');
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(350));
  f = await step(page, 'root350', 'Continue, 350 ms later');
  check('the original transfer finishes once; no transfer left in flight', f.transfers.length === 0 && f.views.shop === 'playing@700', { v: f.views, t: f.transfers });
  const arr = await page.evaluate(() => window.__relay.reader.nav.arrivals.filter((a) => a.view === 'shop').map((a) => a.key));
  eq('exactly one Shop arrival, and none from the inner story', arr, ['charge:orders->payments']);
  check('no page errors', errs.length === 0, errs);
  await ctx.close();
}
{ // ancestor selection skips levels
  const { page, ctx } = await open('shop', { w: 680 });
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(350));
  await clickSettle(page, 'node:payments'); await clickSettle(page, 'node:retry');
  await click(page, 'explore-toggle'); await clickSettle(page, 'outline:shop.orders');
  await step(page, 'ancestor', 'Shop › Orders after Retries visit');
  await clickSettle(page, 'crumb:shop');
  const f = await step(page, 'ancestor', 'choose Shop in the path');
  check('ancestor selection goes straight to Shop, paused at 350 ms', f.current === 'shop' && f.views.shop === 'paused@350', f.views);
  check('after choosing an ancestor Back is gone (history truncated)', !f.backVisible && f.nav.stack.length === 0, f.nav.stack);
  check('ancestor selection returns focus to the plate that left Shop', f.active === 'node:payments', f.active);
  await ctx.close();
}
{ // unstarted poster
  const { page, ctx } = await open('shop', { w: 680 });
  let f = await step(page, 'poster', 'poster');
  const cap0 = f.caption;
  await clickSettle(page, 'node:payments'); await step(page, 'poster', 'enter Payments');
  await click(page, 'back'); await page.waitForTimeout(60);
  f = await step(page, 'poster', 'back to Shop');
  check('poster survives the round trip', f.caption === cap0 && f.buttons.includes('Play from start') && f.views.shop === 'poster@0', { c: f.caption, b: f.buttons, v: f.views });
  await ctx.close();
}
{ // interruptions with real entrance timers
  const { page, ctx } = await open('shop', { w: 680 });
  await page.evaluate(() => {
    const r = document.querySelector('.reader');
    r.querySelector('[data-control="node:payments"]')?.click();
    r.querySelector('[data-control="explore-toggle"]')?.click();
    r.querySelector('[data-control="outline:shop.orders"]')?.click();
  });
  await settled(page); await page.waitForTimeout(400);
  let f = await step(page, 'interrupt', 'Payments entrance interrupted by outline jump to Orders');
  check('settles on the last choice', f.current === 'shop.orders' && f.heading === 'Orders' && f.activeIsHeading, { c: f.current, h: f.heading, a: f.active });
  eq('history holds only Shop; the abandoned destination is not a visit', f.nav.stack, ['shop']);
  const ann = await page.evaluate(() => window.__relay.announcements);
  eq('one announcement, for the last destination', ann, ['Orders, inside Shop']);
  await click(page, 'back'); await page.waitForTimeout(60);
  f = await step(page, 'interrupt', 'Back');
  check('Back goes to Shop', f.current === 'shop');
  // descendant control during the entrance
  await page.evaluate(() => {
    const r = document.querySelector('.reader');
    r.querySelector('[data-control="node:payments"]')?.click();
    r.querySelector('[data-control="node:retry"]')?.click();
  });
  await settled(page); await page.waitForTimeout(400);
  f = await step(page, 'interrupt', 'Payments plate operated mid-entrance, opening Retries');
  eq('Retries entered during Payments entrance keeps Payments in history', f.nav.stack, ['shop', 'shop.payments']);
  // back during an entrance
  await page.evaluate(() => { const r = document.querySelector('.reader'); r.querySelector('[data-control="back"]').click(); r.querySelector('[data-control="back"]')?.click(); });
  await settled(page); await page.waitForTimeout(400);
  f = await step(page, 'interrupt', 'Back twice quickly');
  check('rapid Back settles on Shop', f.current === 'shop' && f.nav.stack.length === 0, f.nav);
  // real-time interruption with pointer clicks 60 ms apart
  await page.click('[data-control="node:orders"]'); await page.waitForTimeout(60);
  await click(page, 'explore-toggle'); await click(page, 'outline:shop.payments');
  await settled(page); await page.waitForTimeout(400);
  f = await step(page, 'interrupt', 'pointer interruption 60 ms apart');
  check('pointer interruption settles on Payments, history [shop]', f.current === 'shop.payments' && JSON.stringify(f.nav.stack) === '["shop"]', f.nav);
  const lk = await page.evaluate(() => window.__relay.leaks());
  eq('no timers left after the last entrance', lk.timers, 0);
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'reduced-motion';
{
  const { page, ctx } = await open('shop', { w: 680, reduced: true });
  let f = await facts(page);
  check('reduced motion: no Play control, step buttons shown, poster step marked', !f.player.includes('Play from start') && f.player.includes('Step 1') && f.playerCaption.startsWith('Preview'), f.player);
  await click(page, 'node:payments');
  f = await facts(page);
  check('reduced motion: entering is instant (no entrance in flight, no animation class)', !f.entering && !(await page.locator('.canvas.entering').count()), f.entering);
  check('reduced motion: heading focused immediately and path announced once', f.activeIsHeading, f.active);
  await page.waitForTimeout(100);
  eq('reduced motion: one announcement', await page.evaluate(() => window.__relay.announcements), ['Payments, inside Shop']);
  await click(page, 'back'); await page.waitForTimeout(60);
  await click(page, 'step:2'); f = await facts(page);
  check('reduced motion: step selection switches instantly and keeps focus', f.active === 'step:2' && f.nav.views.shop === 'paused@8500' && /^Step 3 of 3/.test(f.playerCaption), { a: f.active, c: f.playerCaption, v: f.nav.views });
  await ctx.close();
}
{ // switching reduced motion on while playing, then going inside and back
  const { page, ctx } = await open('shop', { w: 680 });
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(350));
  let f = await facts(page);
  check('before: transfer in flight', f.transfers.length === 1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(100);
  f = await step(page, 'reduced', 'reduced motion enabled at 350 ms');
  check('enabling reduced motion settles the step and stops playback', f.transfers.length === 0 && f.views.shop === 'paused@700' && !f.buttons.includes('Pause') && f.buttons.includes('Step 1'), { t: f.transfers, v: f.views, b: f.buttons });
  await clickSettle(page, 'node:orders'); await click(page, 'back'); await page.waitForTimeout(60);
  f = await step(page, 'reduced', 'round trip under reduced motion');
  check('round trip keeps the settled step, nothing restarts', f.views.shop === 'paused@700' && f.transfers.length === 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.waitForTimeout(100);
  f = await step(page, 'reduced', 'full motion again');
  check('returning to full motion needs an explicit action', f.views.shop === 'paused@700' && f.buttons.includes('Continue') && f.transfers.length === 0 && /^Step 1 of 3/.test(f.caption), { v: f.views, b: f.buttons });
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'width-and-tab';
{
  const { page, ctx } = await open('shop', { w: 1120, h: 800 });
  await click(page, 'outline:shop.payments'); await settled(page);
  await click(page, 'node:retry'); await settled(page); await page.waitForTimeout(60);
  await click(page, 'primary'); await page.evaluate(() => window.__relay.advance(1000));
  let f = await step(page, 'resize', 'Retries at 1120, 1000 ms');
  const before = { current: f.current, stack: f.nav.stack, views: f.nav.views };
  await page.setViewportSize({ width: 360, height: 640 }); await page.waitForTimeout(150);
  f = await step(page, 'resize', 'resized to 360');
  check('resize: same view, history and checkpoints', f.current === before.current && JSON.stringify(f.nav.stack) === JSON.stringify(before.stack) && JSON.stringify(f.nav.views) === JSON.stringify(before.views), { f: f.nav, before });
  check('resize: mode becomes sheet, closed, no sideways scroll', f.mode === 'sheet' && !f.outlineOpen && f.scroll.sw <= f.scroll.cw, { m: f.mode, o: f.outlineOpen, s: f.scroll });
  await page.setViewportSize({ width: 680, height: 800 }); await page.waitForTimeout(150);
  f = await facts(page);
  check('resize to article: outline closed', f.mode === 'closed' && !f.outlineOpen);
  await ctx.close();
}
{ // tab away with the real clock, then reduced motion, then return
  const { page, ctx } = await open('shop', { w: 680, manual: false });
  await clickSettle(page, 'node:payments'); await clickSettle(page, 'node:retry');
  await click(page, 'primary'); await page.waitForTimeout(400);
  const t = () => page.evaluate(() => window.__relay.reader.nav.vs().t);
  const running = await t();
  check('real clock: playback advances while visible', running > 150, running);
  await page.evaluate(() => window.__relay.setHidden(true));
  const h0 = await t(); await page.evaluate(() => window.__relay.advance(500)); // a stray timer firing while hidden
  await page.waitForTimeout(1500); const h1 = await t();
  check('tab hidden: the story does not advance', h0 === h1, { h0, h1 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(80);
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await page.waitForTimeout(80);
  await page.evaluate(() => window.__relay.setHidden(false)); await page.waitForTimeout(300);
  const f = await facts(page);
  const after = await t();
  check('returning: no catch-up, no automatic restart after reduced-motion round trip', f.nav.views['shop.payments.retry'].startsWith('paused') && after === (await t()), { v: f.nav.views, after });
  const arr = await page.evaluate(() => window.__relay.reader.nav.arrivals.map((a) => a.key));
  check('no duplicated arrival', new Set(arr).size === arr.length, arr);
  await ctx.close();
}

// ---------------------------------------------------------------------------------
trial = 'teardown';
for (const how of ['mid-entrance', 'mid-play']) {
  const { page, ctx, errs } = await open('shop', { w: 680, manual: false });
  if (how === 'mid-entrance') await page.evaluate(() => document.querySelector('[data-control="node:payments"]').click());
  else { await click(page, 'primary'); await page.waitForTimeout(200); }
  await page.evaluate(() => window.__relay.destroy());
  const lk = await page.evaluate(() => window.__relay.leaks());
  eq(`${how}: no timers, frames or listeners left`, lk, { timers: 0, raf: 0, listeners: 0 });
  await page.waitForTimeout(600);
  check(`${how}: host emptied and no errors afterwards`, (await page.evaluate(() => document.getElementById('app').children.length)) === 0 && errs.length === 0, errs);
  await ctx.close();
}

await browser.close();
server.close();
const failed = checks.filter((c) => !c.pass);
if (OUT) {
  fs.writeFileSync(path.join(OUT, 'browser-checks.json'), JSON.stringify({ total: checks.length, failed: failed.length, checks }, null, 1));
  fs.writeFileSync(path.join(OUT, 'browser-traces.json'), JSON.stringify({ traces, measures }, null, 1));
}
console.log(`browser checks: ${checks.length - failed.length}/${checks.length} passed`);
for (const f of failed) console.log(`FAILED [${f.trial}] ${f.name}`);
process.exit(failed.length ? 1 : 0);
