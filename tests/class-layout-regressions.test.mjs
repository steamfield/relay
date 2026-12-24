/** Class layouts that need more than the shared table rules. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { source } from './class-fixtures.mjs'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

test('a free note written in a namespace stays inside its outline at both widths', async () => {
  const view = value(await compile('classDiagram\nnamespace Shop {\nclass Order\nnote "Keep"\n}'))
  for (const drawing of Object.values(view.layouts)) clear(view, drawing)
})

test('the order code fits two rows of three with a straight link between each related pair', async () => {
  const { layouts: { wide } } = value(await compile(source))
  const rows = Map.groupBy(wide.boxes, (box) => box.y)
  const names = (row) => row.sort((a, b) => a.x - b.x).map((box) => box.id)
  assert.deepEqual([...rows.values()].map(names), [
    ['PaymentMethod', 'Order', 'OrderLine'],
    ['Card', 'Customer', 'BusinessCustomer'],
  ])
  assert.deepEqual(wide.routes.map((route) => route.points.length), [2, 2, 2, 2, 2, 2])
})

test('a parent declared first stands above its kind when the link points back to it', async () => {
  const view = value(await compile('classDiagram\nnamespace Shop {\nclass Customer\nclass Buyer\n}\nBuyer --|> Customer'))
  for (const { boxes, routes } of Object.values(view.layouts)) {
    const parent = boxes.find((box) => box.id === 'Customer')
    const child = boxes.find((box) => box.id === 'Buyer')
    assert.ok(parent.y + parent.h < child.y)
    assert.equal(routes[0].points.at(-1).y, parent.y + parent.h)
  }
})

for (const name of ['Logger', 'Serializable'])
  test('a lollipop keeps the word ' + name + ' whole at both widths', async () => {
    const view = value(await compile('classDiagram\nA --() ' + name))
    for (const drawing of Object.values(view.layouts)) {
      clear(view, drawing)
      assert.deepEqual(drawing.boxes.find(({ id }) => id !== 'A').lines, [name])
    }
  })

for (const [where, before, after] of [['on its own', '', ''], ['in a namespace', 'namespace Zoo {\n', '\n}']])
  test('in a diagram that reads up, a parent declared first ' + where + ' stands above its kinds', async () => {
    const view = value(await compile('classDiagram\ndirection BT\n' + before + 'class Animal\nclass Dog\nclass Cat' +
      after + '\nDog --|> Animal\nCat --|> Animal'))
    const [animal, dog, cat] = ['Animal', 'Dog', 'Cat'].map((id) => view.layouts.wide.boxes.find((box) => box.id === id))
    assert.ok(animal.y + animal.h < dog.y && animal.y + animal.h < cat.y)
  })

for (const direction of ['BT', 'RL'])
  test('a kind outside a namespace points ' + direction + ' at its parent beside an unrelated class', async () => {
    const view = value(await compile('classDiagram\ndirection ' + direction +
      '\nnamespace Zoo {\nclass Animal\nclass Other\n}\nclass Dog\nDog --|> Animal'))
    const [animal, dog] = ['Animal', 'Dog'].map((id) => view.layouts.wide.boxes.find((box) => box.id === id))
    assert.ok(direction === 'BT' ? animal.y + animal.h < dog.y : animal.x + animal.w < dog.x)
  })

const inDrawing = ({ width, boxes, routes }, w) => {
  for (const box of boxes) assert.ok(box.x >= 0 && box.x + box.w <= width, box.id)
  for (const { label } of routes) if (label) assert.ok(label.x - w / 2 >= 0 && label.x + w / 2 <= width)
}

test('a long lollipop name fits on a phone, on its own and in a namespace', async () => {
  for (const source of ['Order --() PaymentProcessor', 'namespace Shop {\nclass Order\n}\nOrder --() ' + 'Payment'.repeat(4)])
    inDrawing(value(await compile('classDiagram\n' + source)).layouts.compact, 0)
})

test('a long word on a link between classes or tables stays in a phone drawing', async () => {
  // Sixteen of these in a line are 213 px wide in Chromium.
  for (const source of ['classDiagram\nA --> B : ', 'erDiagram\nA ||--|| B : '])
    inDrawing(value(await compile(source + 'W'.repeat(80))).layouts.compact, 213)
})

for (const source of ['classDiagram\nclass A', 'erDiagram\nA'])
  test(source.replace('\n', ' with ') + ' keeps room for a legend on a phone', async () => {
    assert.equal(value(await compile(source)).layouts.compact.width, 288)
  })

/** Classes C0, C1 and so on with the same members, and the links between them. */
const linked = (count, links, field = 'String name') => ['classDiagram',
  ...Array.from({ length: count }, (_, i) => `class C${i} {\n+${field}\n+save()\n}`), ...links].join('\n')

const meanings = {
  '--|>': 'is a kind of', '..|>': 'acts as', '--*': 'is part of', '--o': 'belongs to', '-->': 'knows about', '..>': 'uses',
}

/** Checks a phone drawing of links between classes: it doesn't scroll, and every link still says all its words. */
function fitsWithItsWords({ view, links }) {
  const { compact } = view.layouts
  assert.ok(compact.width <= 328, compact.width + ' px wide')
  clear(view, compact)
  const said = compact.routes.map(({ label }, i) => (label.lines ?? [view.edges[i].label]).join(' '))
  assert.deepEqual(said, links.map((link) => meanings[link.split(' ')[1]]))
  for (const { id, lines, sections: [fields, methods] } of compact.boxes) {
    assert.deepEqual(lines, [id])
    assert.deepEqual([fields.rows[0].lines, fields.rows[0].type, methods.rows[0].lines], [['name'], ['String'], ['save()']])
  }
}

// These were 60, 52 and 46 px too wide, because up to eleven links run side by side.
for (const links of [
  ['C1 ..|> C5', 'C7 --|> C5', 'C4 ..|> C1', 'C1 --|> C5', 'C1 --* C7', 'C0 --> C4', 'C7 --o C3', 'C7 ..> C4',
    'C3 --o C6', 'C4 --* C6', 'C6 --o C3', 'C3 --> C5'],
  ['C0 --* C7', 'C7 ..|> C2', 'C2 --o C4', 'C3 --* C5', 'C5 --* C6', 'C7 --|> C0', 'C2 --|> C4', 'C5 --> C3',
    'C5 --* C3', 'C6 --o C0', 'C4 ..|> C0'],
  ['C3 --o C2', 'C6 --|> C7', 'C6 --|> C3', 'C3 --* C1', 'C4 ..|> C2', 'C7 --> C1', 'C5 ..|> C1', 'C2 --* C4',
    'C6 --|> C0', 'C0 --|> C7', 'C4 --> C0', 'C7 --|> C4'],
])
  test(`eight classes with ${links.length} links from ${links[0]} fit a phone with all their words`, async () => {
    fitsWithItsWords({ view: value(await compile(linked(8, links))), links })
  })

test('sixty random class diagrams of up to eight classes fit a phone with all their words', async () => {
  let state = 7
  const pick = (count) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return Math.floor((state * count) / 2 ** 32)
  }
  const arrows = Object.keys(meanings)
  for (let i = 0; i < 60; i++) {
    const count = 3 + pick(6)
    const links = Array.from({ length: count + pick(count + 1) }, () => {
      const from = pick(count)
      return `C${from} ${arrows[pick(arrows.length)]} C${(from + 1 + pick(count - 1)) % count}`
    })
    fitsWithItsWords({ view: value(await compile(linked(count, links))), links })
  }
})

test('classes keep their width on a phone when a narrower one would break a row', async () => {
  const links = ['C0 --> C2', 'C0 --> C3', 'C0 --> C4', 'C1 --> C3', 'C1 --> C4', 'C2 --> C4']
  const { compact } = value(await compile(linked(5, links, 'PaymentStatus lastStatus'))).layouts
  for (const { w, sections: [fields] } of compact.boxes) {
    assert.equal(w, 230)
    assert.deepEqual([fields.rows[0].lines, fields.rows[0].typeY], [['lastStatus'], undefined])
  }
})
