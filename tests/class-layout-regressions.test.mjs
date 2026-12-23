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
