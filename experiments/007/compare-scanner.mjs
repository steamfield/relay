// Compare the two spike parsers on the same fixture edits. No document renderer is involved.
import assert from 'node:assert/strict';
import { scan } from '../003/scanner.mjs';
import { variants } from './src/fixtures.mjs';
import { buildModel } from './src/model.mjs';

const inputs = variants();
const fence = (md, index) => [...md.matchAll(/```mermaid\n([\s\S]*?)```/g)][index][1];
function checkView(md, index, path, local, boundary, drift) {
  const parsed = scan(fence(md, index));
  const model = buildModel(md);
  assert.deepEqual(model.errors, []);
  const view = model.byPath.get(path);
  assert.deepEqual(parsed.nodes.map(n => n.id).sort(), [...local,...boundary].sort());
  assert.deepEqual([...view.locals.keys()], local);
  assert.deepEqual([...view.boundary.keys()], boundary);
  assert.deepEqual(view.labelDrift, drift);
}

for (const [key, path, id, local, boundary] of [
  ['platform', 'shop.orders', 'db', ['http','valid','price','payclient','writer','outbox','wcache'], ['gateway','payments','db','events']],
  ['shop', 'shop.payments', 'orders', ['api','retry','pending'], ['orders','bank']],
]) {
  const body = fence(inputs[key + '+collision'].markdown, 1);
  assert.throws(() => scan(body), ({diagnostic: d}) => {
    assert.equal(d.code, 'E_CONFLICT');
    assert.equal(body.slice(d.related.start, d.related.end), id);
    assert.equal(body.slice(d.range.start, d.range.end), id);
    assert.ok(d.related.end < d.range.start);
    return true;
  });
  checkView(inputs[key + '+collision-fixed'].markdown, 1, path, local, boundary, []);
  console.log(key, 'duplicate rejected at both declarations, repaired membership verified');
}

const drift = inputs['shop+collision-drift'].markdown;
for (const label of ['Bank file', 'Provider']) {
  checkView(drift.replace('bank[Bank file]', 'bank[' + label + ']'), 2, 'shop.payments.retry',
    ['queue','worker'], ['api','bank'], [{id:'bank', parentLabel:'Card provider', childLabel:label}]);
}
checkView(drift.replace('bank[Bank file]', 'file[Bank file]').replace('%%@send worker -> bank', '%%@send worker -> file'),
  2, 'shop.payments.retry', ['queue','worker','file'], ['api'], []);
console.log('Both changed labels retain the boundary. A fresh ID makes the file local.');
