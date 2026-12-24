/** Checks where the words of a published relation or field appear in each drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeScene, encodeScene, validateScene } from '@steamfield/relay/payload'
import { scene } from './er-fixtures.mjs'
import { value } from './fixtures.mjs'

function refused(store, location) {
  const result = validateScene(store)
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => [d.code, d.location]), [['E_PAYLOAD', location]])
}

function unmarked() {
  const store = structuredClone(scene)
  store.edges[0].ends = { from: 'none', to: 'none' }
  delete store.edges[0].endWords
  for (const layout of Object.values(store.layouts)) delete layout.routes[0].ends
  return store
}

test('two unmarked ends publish without words or positions in either drawing', () => {
  const store = unmarked()
  assert.deepEqual(value(decodeScene(value(encodeScene(store)))), store)
})

for (const [name, location, change] of [
  ['an empty set of words', '$.edges[0].endWords', (s) => (s.edges[0].endWords = {})],
  ['an empty set of positions', '$.layouts.compact.routes[0].ends', (s) => {
    s.layouts.compact.routes[0].ends = {}
  }],
])
  test('a link with no marks refuses ' + name, () => {
    const store = unmarked()
    change(store)
    refused(store, location)
  })

test('the limit on distance to the end of a link also applies diagonally', () => {
  const store = structuredClone(scene)
  // The link starts at (244, 64). Moving 15 across and 20 up puts the words 25 px away.
  Object.assign(store.layouts.wide.routes[0].ends.from, { x: 259, y: 44 })
  refused(store, '$.layouts.wide.routes[0].ends.from')
})

test('a type on a line of its own must sit below its field name', () => {
  const store = structuredClone(scene)
  store.layouts.compact.boxes[0].sections[0].rows[0].typeY = 40
  refused(store, '$.layouts.compact.boxes[0].sections[0].rows[0].typeY')
})

const change = (edit) => {
  const store = structuredClone(scene)
  edit(store.layouts)
  return store
}
const customer = ({ wide }) => wide.boxes[0].sections[0].rows

for (const [name, edit] of [
  ['across from the line', ({ compact }) => {
    Object.assign(compact.routes[0].ends.to, { x: 240, y: 485, lines: ['any', 'number'] })
  }],
  ['above the lower table', ({ compact }) => {
    Object.assign(compact.routes[1].ends.to, { y: 201, lines: ['any', 'number'] })
  }],
])
  test('words in two lines ' + name + ' are as near to their link as their last line', () => {
    const store = change(edit)
    assert.deepEqual(value(validateScene(store)), store)
  })

const rows = '$.layouts.wide.boxes[0].sections[0].rows'
for (const [name, place, edit] of [
  ['in another order', rows + '[1].y', (rows) => ([rows[0].y, rows[1].y] = [rows[1].y, rows[0].y])],
  ['on one line', rows + '[1].y', (rows) => (rows[1].y = rows[0].y)],
  ['over the name of the table', rows + '[0].y', (rows) => (rows[0].y = 0)],
  ['with a type on the next field', rows + '[1].y', (rows) => (rows[0].typeY = 75)],
  ['with a type on the second line of a name', rows + '[0].typeY', (rows) => {
    Object.assign(rows[0], { lines: ['i', 'd'], typeY: 54 })
  }],
  ['past the end of the table', rows, (rows) => (rows[3].lines = [...'joined_on'])],
])
  test('fields drawn ' + name + ' are refused', () => refused(change((layouts) => edit(customer(layouts))), place))

for (const [way, i] of [['up', 1], ['left', 0]])
  test('a link that never goes ' + way + ' can’t be said to', () => {
    refused(change(({ wide }) => (wide.routes[i].reads = way)), `$.layouts.wide.routes[${i}].reads`)
  })

for (const [name, words] of [
  ['run back over', { anchor: 'end' }], ['start on', { x: 225, y: 64 }],
])
  test('words that ' + name + ' the table at their end are refused', () => {
    const store = change(({ wide }) => Object.assign(wide.routes[0].ends.from, words))
    refused(store, '$.layouts.wide.routes[0].ends.from')
  })
