/** The marks, folds and colors a change of look has to keep in step with their parts. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { outcome } from '@steamfield/relay/story'
import { drawing } from '../dist/render/drawing.js'
import { allPrints } from '../dist/render/prints/all.js'
import { types } from '../dist/render/svg.js'
import { value } from './fixtures.mjs'
import { all, drawn, fence, look, scenesOf } from './look-fixtures.mjs'
import { scene } from './state-play-fixtures.mjs'

test('a heavier link enlarges its arrowhead and starting dot together', () => {
  const svg = drawn(scene, 'wide', { links: 'track' })
  const end = svg.split('data-terminal="due&gt;sent"')[1].split('</g>')[0]
  assert.match(end, /rotate\(0\) scale\(1\.5\)/)
  assert.deepEqual(all(end, 'r'), [4.125])
})

test('a flowchart link stops at its enlarged circle within the twelve pixels before the turn', async () => {
  const [view] = await scenesOf(fence('flowchart LR\n  a[Shop] --o b[Bank]'))
  const svg = drawn(view, 'wide', { links: 'track' })
  const [, end] = /data-route="a&gt;b"[^>]*><path d="M[^"]*L([\d.]+) /.exec(svg)
  const [, x, scale] = /data-end="circle" transform="translate\(([\d.]+) [^"]*scale\(([\d.]+)\)/.exec(svg)
  assert.equal(Number(x) - Number(end), 12)
  assert.equal(9 * Number(scale), 12)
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
