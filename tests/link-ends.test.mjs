/** What a link shows where it meets a part: at rest, while a message travels, and in words. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compile, renderFigure, renderSvg } from 'relay-diagrams'
import { decodeScene, encodeScene } from 'relay-diagrams/payload'
import { value } from './fixtures.mjs'

/** Each line with an end, and without one. */
const lines = { solid: ['--', '---'], dotted: ['-.-', '-.-'], thick: ['==', '==='] }
/** One link with these characters at its ends, as in `o--x`. */
const link = (from, to, line = 'solid') => from + (to ? lines[line][0] + to : lines[line][1])
const draw = async (source, options) => {
  const scene = value(await compile(source))
  return { scene, svg: value(renderSvg(scene, options)) }
}

/** The marks drawn at each end of the only link, by where they are. */
function marks({ scene, svg }, layout = 'wide') {
  const { points } = scene.layouts[layout].routes[0]
  const group = svg.slice(svg.indexOf('data-terminal='))
  const at = (point) =>
    [...group.matchAll(/<\w+([^>]*)transform="translate\(([\d.-]+) ([\d.-]+)\)([^>]*)>/g)]
      .filter(([, , x, y]) => Math.hypot(x - point.x, y - point.y) < 0.01)
      .map(([, before, , , after]) => /data-end="(\w+)"/.exec(before + after)?.[1] ?? 'arrow')
  return [at(points[0]), at(points.at(-1))]
}
const words = async (source) => value(renderFigure(value(await compile(source)), { instanceId: 'x' })).match(/relay-relations">([^<]*)/)[1]

const pairs = [
  ['', '', [], [], 'Shop — Bank'],
  ['', '>', [], ['arrow'], 'Shop → Bank'],
  ['', 'o', [], ['circle'], 'Shop — Bank · circle at Bank'],
  ['', 'x', [], ['cross'], 'Shop — Bank · cross at Bank'],
  ['<', '>', ['arrow'], ['arrow'], 'Shop ↔ Bank'],
  ['o', 'o', ['circle'], ['circle'], 'Shop — Bank · circle at Shop · circle at Bank'],
  ['x', 'x', ['cross'], ['cross'], 'Shop — Bank · cross at Shop · cross at Bank'],
  ['o', 'x', ['circle'], ['cross'], 'Shop — Bank · circle at Shop · cross at Bank'],
  ['o', '>', ['circle'], ['arrow'], 'Shop → Bank · circle at Shop'],
]
for (const [from, to, atFrom, atTo, said] of pairs)
  test('a link written ' + link(from, to) + ' draws those ends on every line, and says so', async () => {
    for (const direction of ['LR', 'TB'])
      for (const line of Object.keys(lines)) {
        const source = `flowchart ${direction}\nshop[Shop] ${link(from, to, line)} bank[Bank]`
        const drawn = await draw(source)
        assert.deepEqual(marks(drawn), [atFrom, atTo], source)
        assert.equal(drawn.scene.edges[0].style, line === 'dotted' ? 'dotted' : 'solid')
        assert.equal(drawn.scene.edges[0].weight, line === 'thick' ? 'thick' : 'normal')
      }
    const text = await words(`flowchart LR\nshop[Shop] ${link(from, to)} bank[Bank]`)
    assert.equal(text, 'Shop, Bank. ' + said)
  })

test('text and a name for the link go with any ends', async () => {
  const { scene } = await draw('flowchart LR\nshop e1@o-- asks --x bank\nshop <-->|swaps| bank')
  assert.deepEqual(
    scene.edges.map(({ id, label, ends }) => [id, label, ends]),
    [['e1', 'asks', { from: 'circle', to: 'cross' }], ['shop>bank#2', 'swaps', { from: 'arrow', to: 'arrow' }]],
  )
})

const story = (arrow, ...steps) =>
  ['flowchart LR', 'shop[Shop] ' + arrow + ' bank[Bank]', '%%@relay 1', ...steps].join('\n')

test('a note with the name of a part is called a note in the text', async () => {
  const scene = value(await compile('flowchart LR\na[Orders] --- n@{ shape: note, label: "Orders" }'))
  assert.match(value(renderSvg(scene)), /Orders \(service, a\) — Orders \(note, n\)/)
})

test('a delivery shows its own mark where it arrives, and the written end comes back after it', async () => {
  const source = story(
    'o--x',
    '%%@step ask "Ask"',
    '%%@send shop -> bank "Pay"',
    '%%@step answer "Answer"',
    '%%@send bank -> shop "Busy" blocked',
    '%%@step rest "Rest"',
    '%%@state bank done',
  )
  const scene = value(await compile(source))
  const at = (step) => marks({ scene, svg: value(renderSvg(scene, { step })) })
  assert.deepEqual(at('ask'), [['circle'], ['arrow']])
  assert.deepEqual(at('answer'), [['arrow'], ['cross']])
  assert.deepEqual(at('rest'), [['circle'], ['cross']])
})

test('a link without arrows can still carry a message, both ways', async () => {
  const scene = value(
    await compile(story('---', '%%@step ask "Ask"', '%%@send shop -> bank', '%%@step answer "Answer"', '%%@send bank -> shop')),
  )
  assert.deepEqual(marks({ scene, svg: value(renderSvg(scene, { step: 'ask' })) })[1], ['arrow'])
  assert.deepEqual(marks({ scene, svg: value(renderSvg(scene, { step: 'answer' })) })[0], ['arrow'])
})

test('a page carries unusual ends, and leaves the usual ones out', async () => {
  const { scene } = await draw('flowchart LR\na o--x b\nb --> c')
  const text = value(encodeScene(scene))
  assert.deepEqual(value(decodeScene(text)).edges.map(({ ends }) => ends), [{ from: 'circle', to: 'cross' }, undefined])
  for (const ends of [{ from: 'none', to: 'arrow' }, { from: 'star', to: 'arrow' }, { from: 'none' }]) {
    const changed = structuredClone(scene)
    changed.edges[1].ends = ends
    assert.equal(encodeScene(changed).ok, false, JSON.stringify(ends))
  }
})

test('an open arrowhead draws, though no flowchart can ask for one', async () => {
  const scene = structuredClone(value(await compile('flowchart LR\na --> b')))
  scene.edges[0].ends = { from: 'none', to: 'open' }
  assert.deepEqual(marks({ scene, svg: value(renderSvg(scene)) }), [[], ['open']])
})
