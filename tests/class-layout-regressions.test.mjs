/** Class layouts that need more than the shared table rules. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile } from 'relay-diagrams'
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
