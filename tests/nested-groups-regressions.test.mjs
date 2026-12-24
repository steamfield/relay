/** Links that name groups and the open targets on a sequence drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromHtml } from 'hast-util-from-html'
import { renderSvg } from '@steamfield/relay/render'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { scene } from './sequence-fixtures.mjs'

test('a group cannot link to itself, even before its header', () => {
  const source = 'flowchart LR\ng --> g\nsubgraph g[Team]\na\nend'
  const [{ code, range }] = parse(source).diagnostics
  assert.deepEqual([code, source.slice(range.start, range.end)], ['E_UNSUPPORTED', '-->'])
})

test('a label on a link endpoint leaves the group title alone and warns at the label', () => {
  const source = 'flowchart LR\na --> g[Other]\nsubgraph g[Team]\nb\nend'
  const { groups, warnings } = value(parse(source))
  assert.deepEqual(groups.map(({ label }) => label), ['Team'])
  assert.deepEqual(
    warnings.map(({ code, range }) => [code, source.slice(range.start, range.end)]),
    [['W_IGNORED', 'Other']],
  )
})

const opens = structuredClone(scene)
opens.nodes[0].inside = { type: 'sequence', count: 1 }
opens.nodes[0].group = 'Shop'
opens.groups.push({ id: 'Shop', label: 'Shop', nodes: ['checkout'], inside: { type: 'flowchart', count: 3 } })
const { wide, compact } = opens.layouts
wide.groups.push({ id: 'Shop', x: 16, y: 4, w: 192, h: 94, headingX: 28, headingY: 11, headingWidth: 120 })
Object.assign(wide.boxes[0], { y: 22, h: 68 })
wide.sequence.lines[0].top = 90
compact.groups.push({
  id: 'Shop', x: 1, y: 1, w: 104, h: 70, headingX: 1, headingY: 1, headingWidth: 100, listed: true,
})
for (const box of compact.boxes) box.h = 64
for (const line of compact.sequence.lines) line.top = 66

const elements = (node) => [node, ...(node.children ?? []).flatMap(elements)]
const drawing = (view, layout) => elements(fromHtml(value(renderSvg(view, { layout })), { fragment: true }))
const words = (node) => node.value ?? node.children.map(words).join('')

test('a small name that opens a sequence has a heavier outline and a last line without an icon', () => {
  const target = drawing(opens, 'compact').find((node) => node.properties?.dataNode === 'checkout')
  const marks = elements(target).filter((node) => node.tagName)
  assert.deepEqual(marks.map((node) => node.tagName), ['g', 'rect', 'text', 'text'])
  const { fill, y, fontSize } = marks[3].properties
  assert.deepEqual(
    [Number(marks[1].properties.strokeWidth), words(marks[3]), fill, Number(y), Number(fontSize)],
    [2, '1 message', '#2254b5', 54, 13],
  )
})

for (const [where, layout, expected] of [
  ['on the frame', 'wide', 'Shop · 3 inside'],
  ['in the legend', 'compact', 'Shop · 3 inside: Checkout'],
  ['with staggered names', 'compact', 'Shop · 3 inside: Checkout'],
])
  test('a box has one target with its count ' + where, () => {
    const view = structuredClone(opens)
    if (where === 'with staggered names') {
      view.layouts.compact.sequence.names = 'staggered'
      delete view.layouts.compact.groups[0].listed
    }
    const targets = drawing(view, layout).filter((node) => node.properties?.dataGroup === 'Shop')
    assert.deepEqual(targets.map(words), [expected])
  })
