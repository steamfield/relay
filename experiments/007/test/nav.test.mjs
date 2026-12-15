import test from 'node:test';
import assert from 'node:assert/strict';
import { traces, shopModel, via } from '../src/scenarios.mjs';
import { Navigator } from '../src/nav.mjs';

const T = traces();

test('Back retraces every visit and restores the original transfer paused at 350 ms', () => {
  const r = T.retrace;
  assert.equal(r.before.shop, 'paused@350');
  assert.equal(r.before.retry, 'done@6400');
  assert.deepEqual(r.afterBack1.stack, ['shop', 'shop.payments']);
  assert.equal(r.afterBack1.current, 'shop.payments.retry');
  assert.equal(r.afterBack1.focus, 'control:explore-toggle@shop.payments.retry', 'jumped from the outline sheet, so focus returns to the Explore control');
  assert.equal(r.home.current, 'shop');
  assert.deepEqual(r.home.stack, []);
  assert.equal(r.home.views.shop, 'paused@350');
  assert.equal(r.idleT, 350, 'returning does not resume');
  assert.deepEqual(r.arrivalsAfterContinue, { 'charge:orders->payments': 1 }, 'Continue finishes the transfer exactly once');
  assert.deepEqual(Object.keys(r.shopArrivalsFinal).sort(), ['charge:orders->payments', 'paid:bank->payments', 'paid:payments->bank', 'paid:payments->orders', 'pending:payments->bank']);
  assert.ok(Object.values(r.shopArrivalsFinal).every((n) => n === 1), 'no duplicated arrival');
  assert.deepEqual(Object.keys(r.retryArrivals).sort(), ['attempt:queue->worker', 'attempt:worker->bank', 'queued:api->queue']);
  assert.ok(Object.values(r.retryArrivals).every((n) => n === 1));
});

test('Back to a parent focuses the plate that opened the child', () => {
  const f = T.retrace.trace.find((s) => s.action === 'back to shop.payments').focus;
  assert.equal(f, 'control:node:retry@shop.payments');
  assert.equal(T.retrace.trace.find((s) => s.action === 'back to shop').focus, 'control:node:payments@shop');
});

test('Back from the inner story trace: parent clock never moved while a child ran', () => {
  const steps = T.retrace.trace.filter((s) => /^enter|^settle|^back/.test(s.action));
  for (const s of steps) if (s.views.shop) assert.equal(s.views.shop, 'paused@350', s.action);
});

test('choosing an ancestor skips levels; the stack is truncated so Back is not a second way up', () => {
  const t = T['ancestor-truncate'];
  assert.equal(t.atShop.current, 'shop');
  assert.deepEqual(t.atShop.stack, []);
  assert.equal(t.canBack, false);
  assert.equal(t.atShop.views.shop, 'paused@350');
  const p = T['ancestor-push'];
  assert.equal(p.canBack, true);
  assert.equal(p.afterBack.current, 'shop.orders', 'push policy: Back after "Shop" goes forward again');
});

test('pending poster survives a round trip and still offers Play from start', () => {
  const p = T.poster;
  assert.deepEqual(p.poster, { mode: 'poster', step: 1 });
  assert.deepEqual(p.again, p.poster);
  assert.equal(p.state.mode, 'poster');
  assert.equal(p.state.t, 0);
  assert.deepEqual([p.afterPlay.mode, p.afterPlay.t], ['playing', 0]);
});

test('an interrupted entrance settles on the last choice and never records the abandoned destination', () => {
  const r = T['interrupt-replace'];
  assert.equal(r.settled.current, 'shop.orders');
  assert.deepEqual(r.settled.stack, ['shop']);
  assert.equal(r.afterBack.current, 'shop');
  const p = T['interrupt-push'];
  assert.deepEqual(p.settled.stack, ['shop', 'shop.payments'], 'alternative policy would put an unseen view in history');
  const d = T['interrupt-descendant'].snap;
  assert.deepEqual(d.stack, ['shop', 'shop.payments'], 'a control inside the entering view was operated, so that view counts as visited');
  const b = T['back-during-entrance'].snap;
  assert.equal(b.current, 'shop');
  assert.equal(b.entering, null);
});

test('reduced motion settles the current step and stops playback; entering is instant', () => {
  const r = T['reduced-motion'];
  assert.equal(r.frame.inFlight, 0);
  assert.equal(r.frame.mode, 'paused');
  assert.equal(r.state.t, 700);
  assert.equal(r.ticked, 0);
  assert.equal(r.played, false, 'continuous playback is not offered');
  assert.equal(r.settledImmediately, true);
  assert.equal(r.afterFullMotion.mode, 'paused', 'returning to full motion needs an explicit action');
});

test('a hidden tab never advances the story and leaves no catch-up', () => {
  const r = T['hidden-tab'];
  assert.equal(r.hiddenAdv, 0);
  assert.equal(r.visAdv, 100);
  assert.equal(r.t, 450);
  assert.deepEqual(r.arrivals, {}, 'the transfer still needs 250 ms, no catch-up arrival');
});

test('an all-static tree has no player at any level and still navigates', () => {
  const r = T['all-static'];
  assert.equal(r.canPlayRoot, false);
  assert.equal(r.canPlayChild, false);
  assert.equal(r.snap.current, 'shop');
});

test('ancestor chosen after an outline deep link replaces the current view instead of pushing it', () => {
  const r = T['ancestor-not-in-history'];
  assert.deepEqual(r.mid.stack, ['shop']);
  assert.equal(r.mid.current, 'shop.payments');
  assert.equal(r.end.current, 'shop');
});

test('destroying mid-transition freezes every operation', () => {
  const r = T.destroy;
  assert.deepEqual([r.enter, r.back, r.tick, r.play, r.entering], [false, false, 0, false, null]);
});

test('histories are scoped to one diagram instance: two readers over one document share nothing', () => {
  const m = shopModel();
  const a = new Navigator(m, 'shop', {}), b = new Navigator(m, 'shop', {});
  a.play(); a.tick(350);
  a.enter('shop.payments', via.D('payments')); a.settle();
  a.enter('shop.payments.retry', via.D('retry')); a.settle();
  assert.equal(b.current, 'shop');
  assert.deepEqual(b.stack, []);
  assert.equal(b.vs('shop').mode, 'poster');
  b.enter('shop.orders', via.D('orders')); b.settle();
  a.back();
  assert.equal(a.current, 'shop.payments');
  assert.equal(b.current, 'shop.orders');
  assert.deepEqual(b.stack.map((e) => e.view), ['shop']);
  assert.equal(a.vs('shop').mode, 'paused');
  assert.equal(b.vs('shop').mode, 'poster');
});

for (const source of ['playing', 'hidden', 'manually selected']) {
  test('motion preference round trip keeps the same settled outcome when ' + source, () => {
    const n = new Navigator(shopModel(), 'shop');
    if (source === 'manually selected') n.selectStep(0);
    else { n.play(); n.tick(350); }
    if (source === 'hidden') { n.enter('shop.payments', via.D('payments')); n.settle(); }
    const expected = {
      stepIndex: 0, states: {
        orders: { id:'orders', state:'running', detail:'' },
        payments: { id:'payments', state:'running', detail:'' }
      }, inFlight: [], settled: true, mode: 'paused'
    };
    n.setReducedMotion(true);
    assert.deepEqual(n.frame('shop'), expected);
    n.setReducedMotion(false);
    if (source === 'hidden') n.back();
    n.tick(500);
    assert.deepEqual(n.frame(), expected);
    assert.deepEqual(n.arrivals, []);
    assert.equal(n.vs().t, 700);
    n.play();
    n.tick(2499);
    assert.deepEqual(n.frame(), { ...expected, mode:'playing', local:3199 });
    n.tick(1);
    assert.deepEqual(n.frame().inFlight, [{from:'payments',to:'bank',label:'Charge',blocked:true,fraction:0}]);
    n.tick(700);
    assert.deepEqual(n.arrivals, [{view:'shop', key:'pending:payments->bank', at:3900}]);
  });
}

test('invalid selections preserve the unstarted poster', () => {
  const n = new Navigator(shopModel(), 'shop');
  const poster = n.frame();
  for (const id of [undefined, null, NaN, 0.5, '0', {}, -1, 3]) {
    assert.equal(n.selectStep(id), false);
    assert.deepEqual(n.frame(), poster);
  }
});

test('inspection of the last delivery preserves the reading pause before completion', () => {
  const n = new Navigator(shopModel(), 'shop');
  n.selectStep(2);
  assert.deepEqual(n.vs(), {t:8500, mode:'paused', step:2, selected:2});
  const frame = n.frame();
  assert.deepEqual([frame.stepIndex, frame.states.orders.state, frame.states.payments.state, frame.inFlight],
    [2, 'done', 'done', []]);
  n.play();
  n.tick(1499);
  assert.equal(n.frame().mode, 'playing');
  n.tick(1);
  assert.deepEqual(n.frame(), {...frame, mode:'done'});
  assert.deepEqual(n.arrivals, []);
});
