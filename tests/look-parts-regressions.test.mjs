/** The marks, folds and colors a change of look has to keep in step with their parts. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outcome } from '@steamfield/relay/story'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { sizes } from '../dist/render/prints/sizes.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { all, drawn, fence, look, near, scenesOf } from './look-fixtures.mjs'
import { scene } from './state-play-fixtures.mjs'

test('a heavier link enlarges its arrowhead and starting dot together', () => {
  const { head } = sizes.links.track
  assert.ok(head > 1)
  const svg = drawn(scene, 'wide', { links: 'track' })
  const end = svg.split('data-terminal="due&gt;sent"')[1].split('</g>')[0]
  near(/rotate\(0\) scale\(([\d.]+)\)/.exec(end)[1], head)
  near(all(end, 'r'), [2.75 * head])
})

test('a flowchart link stops at its enlarged circle within the twelve pixels before the turn', async () => {
  const [view] = await scenesOf(fence('flowchart LR\n  a[Shop] --o b[Bank]'))
  const svg = drawn(view, 'wide', { links: 'track' })
  const [, end] = /data-route="a&gt;b"[^>]*><path d="M[^"]*L([\d.]+) /.exec(svg)
  const [, x, scale] = /data-end="circle" transform="translate\(([\d.]+) [^"]*scale\(([\d.]+)\)/.exec(svg)
  near(Number(x) - Number(end), 12)
  near(9 * Number(scale), 12)
})

test('dotted lines stay dotted at every weight, on the map and in the key', async () => {
  const markdown = fence('flowchart LR\n  a[Shop] -.-> b@{ shape: das, label: "Orders" } ==> c[Bank]')
  const [view] = await scenesOf(markdown)
  for (const links of ['fine', 'regular', 'heavy', 'track']) {
    const dotted = [...drawn(view, 'wide', { links }).matchAll(/stroke-width="([\d.]+)" +stroke-dasharray="4 ([\d.]+)"/g)]
    assert.equal(dotted.length, 2)
    // Each round cap takes half the weight of the line.
    for (const [text, weight, gap] of dotted) assert.ok(gap - weight >= 1.99, text)
  }
})

test('a heavier note carries the same weight around its fold', async () => {
  const [view] = await scenesOf(fence('flowchart LR\n  n@{ shape: note, label: "Kept a year" }'))
  const note = drawn(view, 'wide', { line: 'heavy' }).split('data-node="n"')[1].split('<text')[0]
  assert.deepEqual(all(note, 'stroke-width'), [1.5, 1.5])
})

test('soft corners reach the sample of an ordinary part in the legend', async () => {
  const [view] = await scenesOf(fence('flowchart LR\n  a[Shop] --> b[(Orders)]'))
  const key = drawn(view, 'wide', { corners: 'soft' }).split('data-legend')[1]
  assert.deepEqual(all(key, 'rx'), [6])
})

// The public entry has only the offset print. Supply the other print through the same boundary as the player.
function printed(view, changes, step) {
  const print = { offset: { ...allPrints.print.offset, ...changes } }
  return drawing(types, { ...allPrints, print }, { ...view, look }, value(outcome(view, step)), 'wide', 'light')
}

test('a print inside a current state leaves the arrow and starting dot at its edge', () => {
  const view = structuredClone(scene)
  view.edges.push({ ...view.edges.find((e) => e.id === 'due>sent'), id: 'back', from: 'sent', to: 'due' })
  view.layouts.wide.routes.push({
    key: 'back', points: [{ x: 848, y: 236 }, { x: 788, y: 236 }], distances: [0, 60], label: null,
  })
  const ends = (svg, key) => svg.split(`data-terminal="${key}"`)[1].split('</g>')[0]
  const outside = printed(view, {}, 'ship')
  assert.match(ends(outside, 'back'), /translate\(794 236\)/)
  assert.doesNotMatch(ends(outside, 'due&gt;sent'), /<circle/)
  const inside = printed(view, { reach: () => 0 }, 'ship')
  assert.match(ends(inside, 'back'), /translate\(788 236\)/)
  assert.match(ends(inside, 'due&gt;sent'), /<circle cx="788" cy="220"/)
})

test('the store name stays legible on both shades of a print in both modes', async () => {
  const [view] = await scenesOf(fence('flowchart LR\n  a[(Orders)]'))
  const svg = printed(view, {
    behind(color, face, { mode }) {
      const values = mode === 'light' ? ['#757575', '#111111'] : ['#757575', '#eeeeee']
      return values.map((value) => ({ ...face, value }))
    },
  })
  assert.match(svg, /<text [^>]*fill="#ffffff"[^>]*--own-dark:#000000[^>]*>Orders<\/text>/)
})

/** Every shape a drawing gives its print, on the map and in the key. */
function shapesIn(view, step) {
  const shapes = []
  printed(view, { draw(shape, on) { shapes.push(shape); return allPrints.print.offset.draw(shape, on) } }, step)
  return shapes
}

test('no shape has a transform of its own, so a print can move a copy of it', async () => {
  const [view] = await scenesOf(fence(
    'stateDiagram-v2\n  state paid <<choice>>\n  [*] --> paid\n  paid --> Sent: yes\n  paid --> [*]: no'))
  const shapes = shapesIn(view)
  const choices = shapes.filter(({ size, tag }) => tag === 'path' && ['part', 'sample'].includes(size))
  assert.deepEqual(new Set(choices.map(({ size }) => size)), new Set(['part', 'sample']))
  for (const { geometry } of shapes) assert.doesNotMatch(geometry, /transform/)
  for (const { box } of choices) assert.deepEqual([box.x, box.y], [0, 0])
})

test('a current state gives its print the action color, not one of its author', async () => {
  const painted = structuredClone(scene)
  painted.nodes.find(({ id }) => id === 'due').paint = { fill: { light: '#ffd6a5', dark: '#7a4a1a' } }
  const [current] = shapesIn(painted, 'ship').filter((shape) => shape.current && shape.size === 'part')
    .concat(shapesIn(painted).filter((shape) => shape.current && shape.size === 'part'))
  assert.equal(current.color.token, 'action')
  assert.ok(!current.authored)
})

test('a color for outlines only is a plain sample in the key, as its part is on the map', async () => {
  const [view] = await scenesOf(fence(
    'flowchart LR\n  a[Shop]:::slow --> b[Bank]:::fast\n  classDef slow stroke:#c00000\n  classDef fast fill:#c4e8c2\n' +
    '%%@relay 1\n%%@legend slow "Slow"\n%%@legend fast "Fast"'))
  const samples = shapesIn(view).filter(({ size }) => size === 'sample')
  assert.deepEqual(samples.map(({ color, authored }) => [color?.token, !!authored]), [[undefined, false], ['own', true]])
})
