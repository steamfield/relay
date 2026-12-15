/** Exercise geometry through the same view and article-width interface the server uses. */
import assert from 'node:assert/strict'
import test from 'node:test'
import {layout} from '../layout.mjs'
import {SourceError} from '../contract.mjs'
import {board, pair} from './fixture.mjs'

function clearRoutes(geometry) {
  const used = new Set()
  for (const {key, points} of geometry.routes) {
    const ends = key.split('>').map(id => geometry.boxes.find(box => box.id === id))
    for (const [i, box] of ends.entries()) {
      const [port, neighbor] = i ? [points.at(-1), points.at(-2)] : points
      const location = JSON.stringify(port)
      assert.ok(!used.has(location), 'shared port on ' + key)
      used.add(location)
      const vertical = port.x === neighbor.x
      if (vertical) assert.equal(port.y, i ? box.y : box.y + box.h)
      else assert.equal(port.x, i ? box.x : box.x + box.w)
      assert.ok(Math.hypot(port.x - neighbor.x, port.y - neighbor.y) >= 16)
    }
    for (const [i, p] of points.entries()) {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x <= geometry.width && p.y <= geometry.height)
      if (!i) continue
      const q = points[i - 1]
      assert.ok(p.x === q.x || p.y === q.y)
      for (const box of geometry.boxes) {
        if (ends.includes(box)) continue
        assert.ok(Math.min(p.x, q.x) >= box.x + box.w + 8 || Math.max(p.x, q.x) <= box.x - 8 ||
          Math.min(p.y, q.y) >= box.y + box.h + 8 || Math.max(p.y, q.y) <= box.y - 8,
          key + ' too close to ' + box.id)
      }
    }
  }
}

test('Desktop board ports leave the matching row at its center', async () => {
  const drawing = await layout(board, 960)
  const dispatcher = drawing.boxes.find(box => box.id === 'b')
  const workers = drawing.boxes.filter(box => ['c','d','e'].includes(box.id)).sort((a,b) => a.y - b.y)
  assert.deepEqual(workers.map(box => box.id), ['c','d','e'])
  for (const row of dispatcher.rows) {
    const link = drawing.routes.find(route => route.key === 'b>' + row.id)
    assert.deepEqual(link.points[0], {x:dispatcher.x + dispatcher.w, y:dispatcher.y + row.y + row.h / 2})
  }
  const middle = drawing.routes.find(route => route.key === 'b>d')
  assert.equal(middle.points[0].y, middle.points.at(-1).y)
  clearRoutes(drawing)
})

test('A long identifier and later details wrap without hiding the next worker', async () => {
  const view = structuredClone(board)
  const worker = view.nodes[3]
  worker.label = 'idempotency-key-reconciliation-worker-eu-west-1'
  worker.subtitle = 'Checking the first round of fresh changes'
  worker.details = ['Assign','Waiting for the entire remote team to finish recording their discussion']
  const drawing = await layout(view, 288)
  const [, dispatcher, first, edited, last] = drawing.boxes
  const [, row, next] = dispatcher.rows
  assert.deepEqual(drawing.boxes.map(box => box.id), ['a','b','c','d','e'])
  assert.ok(first.y + first.h < edited.y && edited.y + edited.h < last.y)
  assert.equal(edited.lines.join(''), worker.label)
  assert.equal(row.lines.join(''), worker.label)
  assert.ok(row.lines.length > 1 && row.h >= row.lines.length * 18 && row.y + row.h < next.y)
  assert.equal(edited.subtitle.join(' '), worker.subtitle)
  assert.deepEqual(edited.details.map(detail => [detail.text, detail.lines.join(' ')]),
    worker.details.map(text => [text, text]))
  assert.ok(edited.detailY >= 25 + (edited.lines.length - 1) * 20 + edited.subtitle.length * 18 + 23 + 18)
  assert.ok(edited.details[1].lines.length > 1)
  assert.ok(edited.detailY + (edited.details[1].lines.length - 1) * 18 + 12 <= edited.h)
  clearRoutes(drawing)
})

test('The labeled retry branch has a separate return port and a clear bypass', async () => {
  const nodes = ['Start','Charge','Provider','Retry'].map(label => ({...pair.nodes[0], id:label, label}))
  const edges = [['Start','Charge'], ['Charge','Provider'], ['Charge','Retry','Timeout'], ['Retry','Provider']]
    .map(([from,to,label = '']) => ({from, to, label, heavy:false}))
  for (const width of [288, 960]) {
    const drawing = await layout({...pair, nodes, edges}, width)
    assert.deepEqual(drawing.routes.map(route => route.key), ['Start>Charge','Charge>Provider','Charge>Retry','Retry>Provider'])
    const {label} = drawing.routes[2]
    const [, charge, retry] = drawing.boxes
    if (width === 288) assert.ok(label.y > charge.y + charge.h + 12 && label.y < retry.y - 4)
    else assert.ok(label.x > charge.x + charge.w + 24 && label.x < retry.x - 24)
    clearRoutes(drawing)
  }
})

test('An oversized static label gets a repair instead of clipped text', async () => {
  const view = {...pair, edges:[{...pair.edges[0], label:'W'.repeat(40)}]}
  await assert.rejects(layout(view, 288), error => {
    assert.ok(error instanceof SourceError)
    assert.deepEqual(error.diagnostic, {line:1, column:1, message:'The label on a>b has no clear space.',
      repair:'Shorten the label or widen the preview.'})
    return true
  })
})

test('An even fan-out balances the plain dispatcher and leaves room for each label', async () => {
  const ids = ['north','east','west','south','center','backup']
  const nodes = ['source','dispatch', ...ids].map(id => ({...pair.nodes[0], id, label:id}))
  const edges = [{from:'source', to:'dispatch', label:'', heavy:false},
    ...ids.map(to => ({from:'dispatch', to, label:'Work', heavy:false}))]
  const drawing = await layout({...pair, nodes, edges}, 720)
  const [, dispatcher, ...workers] = drawing.boxes
  const middle = dispatcher.y + dispatcher.h / 2
  assert.equal(middle, (workers[0].y + workers.at(-1).y + workers.at(-1).h) / 2)
  assert.deepEqual(workers.toSorted((a,b) => a.y - b.y).map(worker => worker.id), ids)
  for (const worker of workers) {
    const route = drawing.routes.find(link => link.key === 'dispatch>' + worker.id)
    assert.ok(route.label.x > route.points.at(-2).x + 24 && route.label.x < worker.x - 24)
  }
  clearRoutes(drawing)
})

test('changing board row order keeps peer order and separate routes',async()=>{
  const view=structuredClone(board)
  view.nodes[1].rows=['e','d','c']
  const drawing=await layout(view,960)
  const [client,dispatcher,...peers]=drawing.boxes
  assert.deepEqual(dispatcher.rows.map(row=>row.id),['e','d','c'])
  assert.deepEqual(peers.sort((a,b)=>a.y-b.y).map(box=>box.id),['c','d','e'])
  const wires=drawing.routes.filter(r=>r.key.startsWith('b>'))
  const [top,middle,bottom]=wires.map(r=>r.points.map(p=>p.y))
  assert.ok(Math.max(...top)<Math.min(...middle) && Math.max(...middle)<Math.min(...bottom))
  clearRoutes(drawing)
})
