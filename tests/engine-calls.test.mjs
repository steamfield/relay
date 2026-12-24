/** How often the layout engine runs for one diagram, and how. Times vary by machine, and these don't. */
import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import ELK from 'elkjs/lib/elk.bundled.js'
import { compile } from 'relay-diagrams'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const placement = 'elk.layered.nodePlacement.strategy'
const run = ELK.prototype.layout
let calls = []
ELK.prototype.layout = function (graph, ...rest) {
  calls.push({ input: JSON.stringify(graph), placement: graph.layoutOptions[placement] })
  return run.call(this, graph, ...rest)
}
afterEach(() => { calls = [] })

/** A flowchart with links between any two parts, the same for the same seed. */
function crowded(parts, links, seed) {
  let state = seed
  const pick = (count) => Math.floor(((state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32) * count)
  const seen = new Set()
  while (seen.size < links) {
    const [from, to] = [pick(parts), pick(parts)]
    if (from !== to) seen.add(`p${from} -->|sends| p${to}`)
  }
  const names = Array.from({ length: parts }, (_, i) => `p${i}[Service ${i}]`)
  return ['flowchart LR', ...names, ...seen].join('\n')
}

async function drawn(source) {
  const scene = value(await compile(source))
  for (const layout of Object.values(scene.layouts)) clear(scene, layout)
  return scene.layouts
}

for (const [what, source, most] of [
  ['24 parts and 40 links', crowded(24, 40, 3), 5],
  ['19 parts and 40 links', crowded(19, 40, 1), 6],
  ['12 parts and 24 links', crowded(12, 24, 2), 12],
  ['60 parts and 100 links, the most there can be,', crowded(60, 100, 1), 3],
]) test(what + ' never have the engine place one graph twice', async () => {
  await drawn(source)
  assert.ok(calls.length > 0 && calls.length <= most, calls.length + ' calls')
  assert.equal(new Set(calls.map(({ input }) => input)).size, calls.length)
})

test('a crowded state diagram never has the engine place one graph twice', async () => {
  const links = Array.from({ length: 59 }, (_, i) =>
    `s${i % 30} --> s${(i * 7 + 3 + Math.floor(i / 30)) % 30} : approved`)
  value(await compile(['stateDiagram-v2', ...links].join('\n')))
  assert.ok(calls.length > 1)
  assert.equal(new Set(calls.map(({ input }) => input)).size, calls.length)
})

test('the largest graphs are never placed the way that takes seconds', async () => {
  await drawn(crowded(60, 100, 1))
  assert.deepEqual([...new Set(calls.map((call) => call.placement))], ['LINEAR_SEGMENTS'])
})

for (const words of ['', '|sends|']) test(`a chain ${words && 'with words '}is slow to pass in whatever order its parts are declared`, async () => {
  const ids = Array.from({ length: 24 }, (_, i) => i)
  const outsideIn = ids.map((i) => (i % 2 ? 23 - (i >> 1) : i >> 1))
  const names = outsideIn.map((i) => `p${i}[Service ${i}]`)
  const chain = ids.slice(1).map((i) => `p${i - 1} -->${words} p${i}`)
  await drawn(['flowchart LR', ...names, ...chain, ...ids.slice(0, 17).map(() => 'p0 -->|sends| p23')].join('\n'))
  assert.deepEqual([...new Set(calls.map((call) => call.placement))], ['LINEAR_SEGMENTS'])
})

test('the heaviest graphs draw as soon as one arrangement works', async () => {
  const chain = Array.from({ length: 59 }, (_, i) => `p${i} -->|sends| p${i + 1}`)
  value(await compile(['flowchart LR', ...chain, ...Array.from({ length: 41 }, () => 'p0 -->|sends| p59')].join('\n')))
  assert.equal(calls.length, 1)
})

test('a small graph with a few links more than parts is only placed the careful way', async () => {
  const links = Array.from({ length: 24 }, (_, i) => `p${i % 20} -->|sends| p${(i % 20) + 1 + Math.floor(i / 20)}`)
  await drawn(['flowchart LR', ...links].join('\n'))
  assert.deepEqual([...new Set(calls.map((call) => call.placement))], ['NETWORK_SIMPLEX'])
})

test('namespaces full of linked classes are not placed the way that takes seconds with one class in a rank', async () => {
  const classes = Array.from({ length: 24 }, (_, i) => i)
  const spaces = [0, 1, 2, 3].map((space) =>
    `namespace N${space} {\n${classes.filter((i) => i % 4 === space).map((i) => 'class C' + i).join('\n')}\n}`)
  const links = Array.from({ length: 40 }, (_, i) => `C${i % 24} --> C${(i * 11 + 5) % 24} : uses`)
  value(await compile(['classDiagram', ...spaces, ...links].join('\n')))
  const narrow = JSON.parse(calls.findLast(({ input }) => input.includes('layerBound":"1"')).input)
  assert.equal(narrow.layoutOptions[placement], 'LINEAR_SEGMENTS')
})

test('a small graph with many links goes down the page instead of several pages across', async () => {
  const { wide, compact } = await drawn(crowded(12, 24, 2))
  assert.ok(wide.width <= 1088, 'wide: ' + wide.width)
  assert.ok(compact.width <= 1088, 'phone: ' + compact.width)
})
