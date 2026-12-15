// Scripted traces and the transition table, produced by driving the real Navigator.
import { buildModel } from './model.mjs';
import { Navigator } from './nav.mjs';
import { variants } from './fixtures.mjs';

const V = variants();
export const shopModel = () => buildModel(V.shop.markdown);
export const platformModel = () => buildModel(V.platform.markdown);

const D = (id) => ({ kind: 'diagram', control: `node:${id}` });
const O = (id) => ({ kind: 'outline', control: `outline:${id}` });
const B = (id) => ({ kind: 'breadcrumb', control: `crumb:${id}` });
export const via = { D, O, B };

function run(nav, ms, step = 50) { for (let t = 0; t < ms; t += step) nav.tick(Math.min(step, ms - t)); }
const arrivalCounts = (nav, view) => nav.arrivals.filter((a) => a.view === view).reduce((m, a) => ((m[a.key] = (m[a.key] || 0) + 1), m), {});

// Leave Shop 350 ms into the first transfer, enter static Payments, enter Retries, play it
// to completion, jump to sibling Orders from the outline.
export function toOrdersFrom350(opts = {}) {
  const nav = new Navigator(shopModel(), 'shop', { outlineMode: 'sheet', ...opts });
  nav.play(); run(nav, 350);
  nav.enter('shop.payments', D('payments')); nav.settle();
  nav.enter('shop.payments.retry', D('retry')); nav.settle();
  nav.play(); run(nav, 8000);
  nav.openOutline();
  nav.enter('shop.orders', O('orders')); nav.settle();
  return nav;
}

export function traces() {
  const out = {};

  { // 1. retrace with Back
    const nav = toOrdersFrom350();
    const before = { shop: nav.vs('shop').mode + '@' + nav.vs('shop').t, retry: nav.vs('shop.payments.retry').mode + '@' + nav.vs('shop.payments.retry').t };
    nav.back(); const afterBack1 = nav.snapshot();
    run(nav, 1000); // returning never resumes anything
    nav.back(); nav.back();
    const home = nav.snapshot();
    run(nav, 1000);
    const idle = nav.vs('shop').t;
    nav.play(); run(nav, 350);
    const arrivalsAfterContinue = arrivalCounts(nav, 'shop');
    run(nav, 20000);
    out.retrace = { before, afterBack1, home, idleT: idle, arrivalsAfterContinue, shopArrivalsFinal: arrivalCounts(nav, 'shop'), retryArrivals: arrivalCounts(nav, 'shop.payments.retry'), trace: nav.trace };
  }
  { // 2. ancestor skips levels (truncate) vs push policy
    for (const policy of ['truncate', 'push']) {
      const nav = toOrdersFrom350({ policy: { ancestor: policy } });
      nav.chooseAncestor('shop');
      const atShop = nav.snapshot();
      const canBack = nav.canBack();
      let afterBack = null;
      if (canBack) { nav.back(); afterBack = nav.snapshot(); }
      out[`ancestor-${policy}`] = { atShop, canBack, afterBack, trace: nav.trace };
    }
  }
  { // 3. pending poster
    const nav = new Navigator(shopModel(), 'shop', {});
    const poster = nav.frame();
    nav.enter('shop.payments', D('payments')); nav.settle();
    nav.enter('shop.payments.retry', D('retry')); nav.settle();
    nav.back(); nav.back();
    const again = nav.frame();
    const st = { ...nav.vs('shop') };
    nav.play();
    out.poster = { poster: { mode: poster.mode, step: poster.stepIndex }, again: { mode: again.mode, step: again.stepIndex }, state: st, afterPlay: { ...nav.vs('shop') }, trace: nav.trace };
  }
  { // 4. interrupt an entrance
    for (const interrupt of ['replace', 'push']) {
      const nav = new Navigator(shopModel(), 'shop', { policy: { interrupt } });
      nav.enter('shop.payments', D('payments'));
      nav.enter('shop.orders', O('orders'));
      nav.settle();
      const settled = nav.snapshot();
      nav.back();
      const afterBack = nav.snapshot();
      out[`interrupt-${interrupt}`] = { settled, afterBack, trace: nav.trace };
    }
    const d = new Navigator(shopModel(), 'shop', {});
    d.enter('shop.payments', D('payments'));
    d.enter('shop.payments.retry', D('retry')); d.settle();
    out['interrupt-descendant'] = { snap: d.snapshot(), trace: d.trace };
    const nav = new Navigator(shopModel(), 'shop', {});
    nav.enter('shop.payments', D('payments')); nav.back();
    out['back-during-entrance'] = { snap: nav.snapshot(), trace: nav.trace };
  }
  { // 5. reduced motion
    const nav = new Navigator(shopModel(), 'shop', {});
    nav.play(); run(nav, 350);
    nav.setReducedMotion(true);
    const frame = nav.frame();
    const st = { ...nav.vs('shop') };
    const ticked = nav.tick(500);
    const played = nav.play();
    nav.enter('shop.orders', D('orders'));
    const settledImmediately = nav.entering === null;
    nav.back();
    nav.setReducedMotion(false);
    const back = { ...nav.vs('shop') };
    out['reduced-motion'] = { frame: { mode: frame.mode, step: frame.stepIndex, inFlight: frame.inFlight.length }, state: st, ticked, played, settledImmediately, afterFullMotion: back, trace: nav.trace };
  }
  { // 6. hidden tab
    const nav = new Navigator(shopModel(), 'shop', {});
    nav.play(); run(nav, 350);
    nav.setHidden(true); const hiddenAdv = nav.tick(5000);
    nav.setHidden(false); const visAdv = nav.tick(100);
    out['hidden-tab'] = { hiddenAdv, visAdv, t: nav.vs('shop').t, mode: nav.vs('shop').mode, arrivals: arrivalCounts(nav, 'shop'), trace: nav.trace };
  }
  { // 7. all-static tree + only the visible view runs
    const nav = new Navigator(platformModel(), 'shop', { outlineMode: 'persistent' });
    const canPlayRoot = nav.canPlay();
    nav.enter('shop.orders', D('orders')); nav.settle();
    nav.enter('shop.orders.payclient', D('payc')); nav.settle();
    nav.chooseAncestor('shop');
    out['all-static'] = { canPlayRoot, canPlayChild: nav.canPlay(), snap: nav.snapshot(), trace: nav.trace };
  }
  { // 8. ancestor not in history, deep link by outline
    const nav = new Navigator(shopModel(), 'shop', { outlineMode: 'sheet' });
    nav.enter('shop.payments.retry', O('retry')); nav.settle();
    nav.chooseAncestor('shop.payments');
    const mid = nav.snapshot();
    nav.back();
    out['ancestor-not-in-history'] = { mid, end: nav.snapshot(), trace: nav.trace };
  }
  { // 9. destroy mid-transition
    const nav = new Navigator(shopModel(), 'shop', {});
    nav.play(); run(nav, 100);
    nav.enter('shop.payments', D('payments'));
    nav.destroy();
    out.destroy = { enter: nav.enter('shop.orders', D('orders')), back: nav.back(), tick: nav.tick(100), play: nav.play(), entering: nav.entering, trace: nav.trace };
  }
  return out;
}

// Rows are produced by running the actions, not typed.
export function transitionTable() {
  const rows = [];
  const row = (when, action, nav, f) => {
    const before = nav.snapshot();
    f(nav);
    const a = nav.snapshot();
    rows.push({ when, action, current: `${before.current} -> ${a.current}`, stack: `[${before.stack.join(', ')}] -> [${a.stack.join(', ')}]`, focus: a.focus ?? '(unchanged)', live: a.live });
  };
  const mk = (o = {}) => new Navigator(shopModel(), 'shop', { outlineMode: 'sheet', ...o });
  const shortV = (s) => s;

  let n = mk(); row('At root, empty history', 'Back', n, (x) => x.back());
  n = mk(); row('At root', 'Enter Payments from its diagram plate', n, (x) => { x.enter('shop.payments', D('payments')); x.settle(); });
  n = mk(); row('At root, outline open (sheet)', 'Enter Orders from the outline', n, (x) => { x.openOutline(); x.enter('shop.orders', O('orders')); x.settle(); });
  n = mk({ outlineMode: 'persistent' }); row('At root, outline persistent', 'Enter Orders from the outline', n, (x) => { x.enter('shop.orders', O('orders')); x.settle(); });
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); row('In Payments (entered from diagram)', 'Back', n, (x) => x.back());
  n = mk(); n.openOutline(); n.enter('shop.orders', O('orders')); n.settle(); row('In Orders (entered from closed outline sheet)', 'Back', n, (x) => x.back());
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); n.enter('shop.payments.retry', D('retry')); n.settle(); row('Shop > Payments > Retries', 'Choose ancestor Shop', n, (x) => x.chooseAncestor('shop'));
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); n.enter('shop.payments.retry', D('retry')); n.settle(); row('Shop > Payments > Retries', 'Choose ancestor Payments', n, (x) => x.chooseAncestor('shop.payments'));
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); n.enter('shop.payments.retry', D('retry')); n.settle(); n.openOutline(); n.enter('shop.orders', O('orders')); n.settle(); row('Retries, then jumped to sibling Orders', 'Back', n, (x) => x.back());
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); n.enter('shop.payments.retry', D('retry')); n.settle(); n.openOutline(); n.enter('shop.orders', O('orders')); n.settle(); row('Retries, then jumped to sibling Orders', 'Choose ancestor Shop', n, (x) => x.chooseAncestor('shop'));
  n = mk(); n.enter('shop.payments', D('payments')); row('Entering Payments (not settled)', 'Jump to Orders from the outline', n, (x) => { x.enter('shop.orders', O('orders')); x.settle(); });
  n = mk(); n.enter('shop.payments', D('payments')); row('Entering Payments (not settled)', 'Open Retries from a Payments plate', n, (x) => { x.enter('shop.payments.retry', D('retry')); x.settle(); });
  n = mk(); n.enter('shop.payments', D('payments')); row('Entering Payments (not settled)', 'Back', n, (x) => x.back());
  n = mk({ reducedMotion: true }); row('Reduced motion, at root', 'Enter Payments', n, (x) => x.enter('shop.payments', D('payments')));
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); row('In Payments, outline closed', 'Open outline, then dismiss', n, (x) => { x.openOutline(); x.dismissOutline(); });
  n = mk(); n.enter('shop.payments', D('payments')); n.settle(); row('In Payments', 'Destroy reader', n, (x) => x.destroy());
  void shortV;
  return rows;
}

export function tableMarkdown(rows) {
  const e = (s) => String(s).replaceAll('|', '\\|').replaceAll('shop.', '·');
  return ['| Before | Action | Current | History (oldest first) | Focus target | Announcement |', '| --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${e(r.when)} | ${e(r.action)} | \`${e(r.current)}\` | \`${e(r.stack)}\` | \`${e(r.focus)}\` | ${e(r.live)} |`)].join('\n');
}
