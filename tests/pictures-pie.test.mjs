/** The shape of the pie and the numbers a reader can find in it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layout } from '@steamfield/relay/layout'
import { layoutPicture } from '../dist/picture/draw.js'
import { pieWords } from '../dist/render/words/pie.js'
import { parseMarked } from '../dist/picture/svg.js'
import { value } from './fixtures.mjs'
import { pieView } from './pictures-fixtures.mjs'

function pie(values, options = {}, showsValues = false) {
  const slices = values.map((value, i) => ({ name: String.fromCharCode(65 + i), value }))
  const data = { kind: 'pie', slices, ...(showsValues && { showsValues }) }
  return { ...pieView, picture: { ...pieView.picture, options, data } }
}

async function draw(...args) {
  const { picture } = value(await layout(pie(...args), 720))
  return parseMarked(picture.svg, 0).children
}

const colors = items => items.filter(item => item.name === 'path' && item.attributes.fill.startsWith('fill'))
const labels = items => items.filter(item => item.name === 'text').map(item => item.children.join(''))

test('values from a thousand have commas in the key and the table', async () => {
  const values = [999, 1000, 1200.5]
  const key = labels(await draw(values, {}, true))
  const { html } = pieWords(pie(values).picture.data)
  for (const amount of ['999', '1,000', '1,200.5']) {
    assert.ok(key.includes(amount))
    assert.ok(html.includes('>' + amount + '<'))
  }
})

test('the first quarter runs clockwise from noon to three, then the remaining slices follow', async () => {
  const slices = colors(await draw([1, 2, 1]))
  assert.deepEqual(slices.map(item => [item.attributes.fill, item.attributes.d]), [
    ['fill1', 'M124,12A112,112 0 0,1 236,124L124,124Z'],
    ['fill2', 'M236,124A112,112 0 0,1 12,124L124,124Z'],
    ['fill3', 'M12,124A112,112 0 0,1 124,12L124,124Z'],
  ])
})

test('a highlighted half moves ten pixels with its offset fill and share', async () => {
  const items = await draw([1, 1], { highlightSlice: 'A', textPosition: 0.5, pieOuterStrokeWidth: 3 })
  const [first] = colors(items)
  assert.equal(first.attributes.transform, 'translate(6,6)')
  assert.equal(first.attributes.d, 'M144,22A112,112 0 0,1 144,246L144,134Z')
  assert.equal(items.find(item => item.attributes.stroke === 'stroke').attributes.d, first.attributes.d)
  assert.equal(items.find(item => item.name === 'text').attributes.x, '200')
  assert.equal(items.find(item => item.name === 'circle').attributes['stroke-width'], '3')
})

test('zero and tiny slices have only a key entry and a crowded one percent keeps its wedge', async () => {
  const items = await draw([0, 0.4, 1, 98.6])
  assert.deepEqual(colors(items).map(item => item.attributes.fill), ['fill3', 'fill4'])
  assert.deepEqual(labels(items), ['99%', 'A', '0%', 'B', 'under 1%', 'C', '1%', 'D'])
})

test('a slice that is almost everything is still a circle, and still a ring', async () => {
  for (const options of [{}, { donutHole: 0.5 }]) {
    const [slice] = colors(await draw([1_000_000, 3], options))
    const places = [...slice.attributes.d.matchAll(/A112,112 0 0,1 (\S+?)(?=[A-Z])/g)].map(([, place]) => place)
    assert.deepEqual(places, ['124,236', '124,12'])
    assert.equal(slice.attributes.d.match(/A56,56 /g)?.length, options.donutHole && 2)
  }
})

test('two maximum values still give two halves', async () => {
  const items = await draw([Number.MAX_VALUE, Number.MAX_VALUE])
  assert.deepEqual(labels(items), ['50%', '50%', 'A', 'B'])
})

test('one slice closes a full circle without a radial seam', async () => {
  const items = await draw([7])
  assert.equal(colors(items)[0].attributes.d, 'M124,12A112,112 0 0,1 124,236A112,112 0 0,1 124,12Z')
  assert.deepEqual(labels(items), ['100%', 'A'])
})

test('showData adds a right-aligned value for every row', async () => {
  const items = await draw([7, 7], {}, true)
  assert.deepEqual(labels(items), ['50%', '50%', 'A', '7', 'B', '7'])
  assert.deepEqual(items.filter(item => item.attributes['text-anchor'] === 'end').map(item => item.children[0]), ['7', '7'])
})

test('a centered key goes inside a large hole and beside a small one', async () => {
  for (const [donutHole, inside] of [[0.9, true], [0.2, false]]) {
    const items = await draw([1], { donutHole, legendPosition: 'center' })
    const x = Number(items.find(item => item.name === 'rect').attributes.x)
    assert.equal(x < 124, inside)
  }
})

test('the shares of a donut are in the middle of its ring', async () => {
  const items = await draw([1, 1], { donutHole: 0.5 })
  assert.deepEqual(labels(items), ['50%', '50%', 'A', 'B'])
  const [right, left] = items.filter(item => item.name === 'text').map(item => Number(item.attributes.x))
  assert.deepEqual([right, left], [208, 40])
})

test('below 180 pixels the phone scrolls with a readable pie', async () => {
  const { geometry, fit } = await layoutPicture(pie([1]), 160, 'phone')
  assert.equal(fit.kind, 'wide')
  assert.match(geometry.picture.svg, /A90,90 /)
  assert.equal(geometry.width, 204)
})

test('even at text position zero two halves never put their shares on top of one another', async () => {
  assert.deepEqual(labels(await draw([1, 1], { textPosition: 0 })), ['A', '50%', 'B', '50%'])
})

test('a share over both cuts goes to the key, and the only slice keeps its share there', async () => {
  assert.deepEqual(labels(await draw([55, 45], { textPosition: 0 })), ['A', '55%', 'B', '45%'])
  assert.deepEqual(labels(await draw([1], { textPosition: 0 })), ['100%', 'A'])
})

test('an empty name still has a row and quoted names stay plain text in the authored key color', async () => {
  const view = pie([1, 1], {}, true)
  view.picture.data.slices[0].name = ''
  view.picture.data.slices[1].name = '<東京 & "雨">'
  view.picture.own = [{
    name: 'pieLegendTextColor', color: '#343434', use: 'text', on: 'paper',
    range: { start: 0, end: 7, line: 1, column: 1, endColumn: 8 },
  }]
  const { picture } = value(await layout(view, 720))
  const { children } = parseMarked(picture.svg, 1)
  const key = children.filter(item => item.name === 'text' && item.attributes.fill === 'own0')
  assert.deepEqual(labels(key), ['1', '<東京 & "雨">', '1'])
  assert.equal(Number(key[1].attributes.y) - Number(key[0].attributes.y), 40)
})

test('a share is never 100% while another slice has something', async () => {
  const values = [9970, 20, 0]
  assert.deepEqual(labels(await draw(values)), ['over 99%', 'A', 'B', 'under 1%', 'C', '0%'])
  const { html } = pieWords(pie(values).picture.data)
  assert.match(html, /over 99%/)
  assert.doesNotMatch(html, /100%/)
})
