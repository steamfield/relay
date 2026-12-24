/** Names and commands that could be mistaken for something in the surrounding diagram. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { decodeIndex, encodeIndex, validateScene } from '@steamfield/relay/payload'
import { value } from './fixtures.mjs'
import { scene } from './state-regions-fixtures.mjs'

const root = (body) =>
  '~~~mermaid\nstateDiagram-v2\n' + body + '\n%%@relay 1\n%%@view shop "Shop"\n~~~\n'
const documentOf = (markdown) => value(compileDocument(markdown, { strict: true }))

test('commands embedded in a composite state stay in the inner diagram', () => {
  const markdown = root(`state Active {
    mermaid paying {
      flowchart LR
      bank
      %%@relay 1
      %%@summary "Card payment"
    }
  }`)
  const { views } = documentOf(markdown).roots[0]
  assert.deepEqual(views.map(({ path, summary }) => [path, summary]), [
    ['shop', ''],
    ['shop.paying', 'Card payment'],
  ])
})

test('a quoted state called Active.1.start is one ID along a view path during rename', () => {
  const markdown = root('Active.1.start --> done') +
    '~~~mermaid\nflowchart LR\na\n%%@relay 1\n%%@view shop."Active.1.start"\n~~~\n'
  const part = { root: 0, view: 'shop', id: 'Active.1.start' }
  const renamed = value(renamePart(documentOf(markdown), part, 'ready'))
  assert.equal(renamed.markdown, root('ready --> done') +
    '~~~mermaid\nflowchart LR\na\n%%@relay 1\n%%@view shop.ready\n~~~\n')
})

test('a participant named like the state it opens from is local in the document and the index', () => {
  const markdown = root('state "Taking payment" as pay\npay --> done') +
    '~~~mermaid\nsequenceDiagram\n%%@relay 1\n%%@view shop.pay\npay->>bank: Charge\n~~~\n'
  const { views, index } = documentOf(markdown).roots[0]
  const { label, self, outside } = views[1].nodes[0]
  assert.deepEqual([label, self, outside], ['pay', undefined, false])
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)
  const forged = structuredClone(index)
  forged.views[1].nodes[0].self = true
  assert.equal(decodeIndex(JSON.stringify(forged)).ok, false)
})

for (const [heading, body] of [
  ['a quoted name', 'state "Out for<br>delivery" as Shipping {\nmoving\n}'],
  ['a description', 'state Shipping {\nmoving\n}\nShipping : Out for\\ndelivery'],
])
  test('a composite state with a line break in ' + heading + ' has a heading on one line', () => {
    const { roots, diagnostics } = documentOf(root(body))
    assert.equal(roots[0].views[0].groups[0].label, 'Out for delivery')
    assert.deepEqual(diagnostics, [])
  })

test('renaming accepts every name Mermaid accepts in a link', () => {
  const part = { root: 0, view: 'shop', id: 'paid' }
  for (const next of ['payé', 'order.paid']) {
    const { markdown } = value(renamePart(documentOf(root('placed --> paid')), part, next))
    assert.equal(markdown, root('placed --> ' + next))
  }
})

for (const line of ['class placed,paid late\nclassDef late fill:#ffe3ad', 'style paid fill:#ffe3ad'])
  test('renaming gives Mermaid’s reason when `' + line.split('\n')[0] + '` can’t hold the name', () => {
    const { ok, diagnostics } = renamePart(
      documentOf(root('placed --> paid\n' + line)), { root: 0, view: 'shop', id: 'paid' }, 'order.paid',
    )
    assert.equal(ok, false)
    assert.equal(diagnostics[0].code, 'E_SYNTAX')
    assert.match(diagnostics[0].message, /letters, digits/)
  })

const shipping = 'state Shipping {\nmoving\n--\ndue\n}\nnote right of due : Within 30 days'
const flowchart = '~~~mermaid\nflowchart LR\nbank --> card\n%%@relay 1\n%%@view shop.due\n~~~\n'

/** Makes `bank` a copy, and the count on the state that opens the view agree with that. */
function borrow([{ nodes: states }, { nodes }], same) {
  Object.assign(nodes.find(({ id }) => id === 'bank'), { outside: true, same })
  states.find(({ id }) => id === 'due').inside.count = 1
}
for (const [name, place, change] of [
  ['opens a note', '$.views[1].path', ([{ nodes }, inner]) => {
    const [due, note] = ['due', 'note 1'].map((id) => nodes.find((node) => node.id === id))
    Object.assign(note, { inside: due.inside })
    due.inside = null
    inner.path = 'shop.note%201'
  }],
  ['borrows a note', '$.views[1].nodes', (views) => borrow(views, 'shop.note%201')],
  ['borrows the state it opens', '$.views[1].nodes', (views) => borrow(views, 'shop.due')],
])
  test('the index refuses a view that ' + name, () => {
    const { index } = documentOf(root(shipping) + flowchart).roots[0]
    value(encodeIndex(index))
    const forged = structuredClone(index)
    change(forged.views)
    assert.deepEqual(encodeIndex(forged).diagnostics?.map((d) => [d.code, d.location]), [['E_PAYLOAD', place]])
  })

const nodeAt = (s, id) => s.nodes.find((node) => node.id === id)
function move(s, id, target) {
  for (const group of s.groups) group.nodes = group.nodes.filter((name) => name !== id)
  s.groups.find((group) => group.id === target).nodes.push(id)
  nodeAt(s, id).group = target
}
for (const [name, id, field, change] of [
  ['a note with a link', 'note 1', '', (note) => (note.href = 'https://shop.example')],
  ['a note with something inside', 'note 1', '', (note) => (note.inside = { type: 'state', count: 2 })],
  ['a note from another view', 'note 1', '', (note) => (note.outside = true)],
  ['a note with a subtitle', 'note 1', '', (note) => (note.subtitle = 'Free')],
  ['a note in another group than its state', 'note 1', '.group', (note, s) => move(s, note.id, 'Shipping region 1')],
  ['a state beside the regions of its composite state', 'moving', '.group', (state, s) => move(s, state.id, 'Shipping')],
  ['a state with a name of 81 characters', 'placed', '.label', (state) => (state.label = 'n'.repeat(81))],
])
  test('a scene refuses ' + name, () => {
    value(validateScene(scene))
    const forged = structuredClone(scene)
    change(nodeAt(forged, id), forged)
    const place = '$.nodes[' + scene.nodes.findIndex((node) => node.id === id) + ']' + field
    assert.deepEqual(validateScene(forged).diagnostics?.map((d) => [d.code, d.location]), [['E_PAYLOAD', place]])
  })
