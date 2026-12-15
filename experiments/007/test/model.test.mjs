import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import { variants } from '../src/fixtures.mjs';

const V = variants();
const build = (k) => M.buildModel(V[k].markdown);
const ids = (s) => [...s].sort();

test('platform: 23, 6 and 4 internal parts, with 4 and 2 outside neighbors', () => {
  const m = build('platform');
  assert.deepEqual(m.errors, []);
  assert.deepEqual(m.views.map((v) => [v.path, M.interiorCount(m, v.path), v.boundary.size]), [
    ['shop', 23, 0], ['shop.orders', 6, 4], ['shop.orders.payclient', 4, 2],
  ]);
  assert.deepEqual(ids(m.byPath.get('shop.orders').boundary.keys()), ['db', 'events', 'gateway', 'payments']);
  assert.deepEqual(ids(m.byPath.get('shop.orders.payclient').boundary.keys()), ['http', 'payments']);
});

test('platform: the two Orders labels are different ids and are told apart in text', () => {
  const m = build('platform');
  const root = m.byPath.get('shop');
  const same = [...root.graph.nodes.values()].filter((n) => n.label === 'Orders').map((n) => n.id);
  assert.deepEqual(ids(same), ['db', 'orders']);
  assert.notEqual(M.partLabel(root, 'orders'), M.partLabel(root, 'db'));
  assert.equal(M.partLabel(root, 'orders'), 'Orders (service, Kotlin)');
  assert.equal(M.partLabel(root, 'db'), 'Orders (store, Postgres)');
  // only the service opens
  assert.equal(M.opensTo(m, 'shop', 'orders'), 'shop.orders');
  assert.equal(M.opensTo(m, 'shop', 'db'), null);
});

test('direct-neighbor ids are boundary parts: dashed context, excluded from count and destinations', () => {
  const m = build('platform');
  const o = m.byPath.get('shop.orders');
  assert.ok(o.boundary.has('payments') && !o.locals.has('payments'));
  assert.equal(M.opensTo(m, 'shop.orders', 'payments'), null);
  // identical local ids on different levels stay separate: http is interior in Orders, boundary in Payment client
  assert.ok(o.locals.has('http'));
  assert.ok(m.byPath.get('shop.orders.payclient').boundary.has('http'));
  assert.ok(!m.byPath.get('shop.orders.payclient').locals.has('http'));
});

test('a view that targets an outside neighbor is E_REFERENCE', () => {
  const m = build('platform+boundary-target');
  assert.equal(m.errors.length, 1);
  assert.equal(m.errors[0].code, 'E_REFERENCE');
  assert.match(m.errors[0].msg, /outside neighbor/);
  assert.equal(m.byPath.size, 3, 'valid views survive');
});

test('an id reused for an unrelated part that is not a neighbor stays local', () => {
  const m = build('platform+unrelated-reuse');
  const pc = m.byPath.get('shop.orders.payclient');
  assert.equal(pc.locals.size, 5);
  assert.ok(pc.locals.has('events') && !pc.boundary.has('events'));
  assert.deepEqual(ids(pc.boundary.keys()), ['http', 'payments']);
});

test('an id reused for a part that IS a neighbor is misread as the boundary part, and lint sees it', () => {
  for (const [bad, fixed, view, id, interior] of [
    ['platform+collision', 'platform+collision-fixed', 'shop.orders', 'db', 6],
    ['shop+collision', 'shop+collision-fixed', 'shop.payments', 'orders', 2],
  ]) {
    const b = build(bad).byPath.get(view);
    assert.ok(b.boundary.has(id), `${bad}: ${id} classified as boundary`);
    assert.equal(b.locals.size, interior, `${bad}: new part is not counted`);
    assert.equal(b.graph.labelConflicts.length, 1, `${bad}: same id declared with two labels`);
    assert.equal(b.labelDrift.length, 1);
    const f = build(fixed).byPath.get(view);
    assert.equal(f.locals.size, interior + 1, `${fixed}: remedy restores the count`);
    assert.equal(f.graph.labelConflicts.length, 0);
    assert.equal(f.labelDrift.length, 0);
  }
  // Undrawn variant: label drift is the only signal
  const d = build('shop+collision-drift').byPath.get('shop.payments.retry');
  assert.ok(d.boundary.has('bank'));
  assert.deepEqual(d.labelDrift, [{ id: 'bank', parentLabel: 'Card provider', childLabel: 'Bank file' }]);
});

test('group header owns a view; members keep their own identities', () => {
  const m = build('platform+group');
  assert.deepEqual(m.errors, []);
  const g = m.byPath.get('shop.services');
  assert.equal(g.target.kind, 'group');
  assert.equal(g.title, 'Services');
  assert.deepEqual(ids(g.locals), ['auth', 'catalog', 'orders', 'search']);
  assert.equal(g.boundary.size, 9, 'union of neighbors outside the group');
  assert.ok(!g.boundary.has('auth'));
  assert.deepEqual(M.groupHeaderViews(m, 'shop'), ['services']);
  // the member Orders still opens its own interior from the root
  assert.equal(M.opensTo(m, 'shop', 'orders'), 'shop.orders');
});

test('label changes do not detach a child; titles and breadcrumbs follow the parent label', () => {
  const m = build('platform+rename');
  assert.deepEqual(m.errors, []);
  assert.equal(m.byPath.get('shop.orders').title, 'Order service');
  assert.equal(m.byPath.get('shop.orders.payclient').title, 'Charge client');
  assert.deepEqual(M.breadcrumb(m, 'shop.orders.payclient').map((x) => x.title), ['Shop platform', 'Order service', 'Charge client']);
  const s = M.buildModel(V['shop+rename'].markdown);
  assert.equal(s.byPath.get('shop.payments').title, 'Charges');
  assert.deepEqual(M.breadcrumb(s, 'shop.payments.retry').map((x) => x.title), ['Shop', 'Charges', 'Retries']);
});

test('label identity is ignored: a same-label part with a different id is local', () => {
  const md = V.shop.markdown.replace('  orders[Orders] --> api[Charge API]', '  orders2[Orders] --> api[Charge API]');
  const p = M.buildModel(md).byPath.get('shop.payments');
  assert.ok(p.locals.has('orders2') && !p.boundary.has('orders2'));
});

test('shop: sibling branches, story only where authored, every count from one model', () => {
  const m = build('shop');
  assert.deepEqual(m.errors, []);
  const t = M.outlineTree(m, 'shop');
  assert.deepEqual(t.children.map((c) => c.path), ['shop.payments', 'shop.orders']);
  assert.equal(t.children[0].children[0].path, 'shop.payments.retry');
  assert.deepEqual(m.views.map((v) => [v.path, !!v.story]), [['shop', true], ['shop.payments', false], ['shop.payments.retry', true], ['shop.orders', false]]);
  // Retries has no disclosure cue on its worker: nothing opens
  assert.equal(M.opensTo(m, 'shop.payments.retry', 'worker'), null);
});

test('errors name the offending declaration, valid siblings still read', () => {
  const o = build('shop+orphan');
  assert.deepEqual(o.errors.map((e) => e.code), ['E_REFERENCE', 'E_REFERENCE']);
  assert.ok(o.errors[0].line > 0);
  assert.ok(o.byPath.has('shop.orders'), 'sibling branch survives');
  const c = build('shop+conflict');
  assert.equal(c.errors[0].code, 'E_CONFLICT');
  assert.ok(c.errors[0].other.start > 0, 'carries both source locations');
  assert.ok(c.byPath.has('shop.payments.retry'));
  const syn = M.buildModel(V.shop.markdown.replace('%%@view shop "Shop"', '%%@view shop'));
  assert.equal(syn.errors[0].code, 'E_SYNTAX');
});

test('runs: prose between fences ends the run; the same root may start another run', () => {
  const two = V.shop.markdown.replace('```mermaid\nflowchart LR\n  orders[Orders] --> api', 'Some prose.\n\n```mermaid\nflowchart LR\n  orders[Orders] --> api');
  const m = M.buildModel(two);
  assert.ok(!m.byPath.has('shop.payments'));
  assert.equal(m.errors[0].code, 'E_REFERENCE');
});

test('story sampler: 700 ms transfer, 350 ms is halfway, arrival at 700 ms', () => {
  const s = build('shop').byPath.get('shop').story;
  assert.equal(s.total, 10000);
  assert.equal(s.posterIndex, 1);
  const f = M.sampleStory(s, { t: 350 });
  assert.equal(f.stepIndex, 0);
  assert.deepEqual(f.inFlight.map((x) => [x.from, x.to, x.fraction]), [['orders', 'payments', 0.5]]);
  assert.deepEqual(f.states, {});
  const g = M.sampleStory(s, { t: 700 });
  assert.deepEqual(g.inFlight, []);
  assert.equal(g.states.orders.state, 'running');
});
