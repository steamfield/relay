/** Shape names outside Mermaid's documented groups and settings on more than one part. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLOW_SHAPE_NAMES } from '@mermaid-js/shared/parser/flow'
import { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import { compile } from 'relay-diagrams'
import { encodeScene } from 'relay-diagrams/payload'
import { layout } from 'relay-diagrams/layout'
import { parse } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'

test('every shape name the parser accepts has an outline, including its undocumented names', () => {
  for (const name of FLOW_SHAPE_NAMES) {
    const source = `flowchart LR\na@{ shape: ${name} }`
    if (!parseFlowchart(source).diagnostics.length) assert.ok(value(parse(source)).nodes[0].shape, name)
  }
})

test('one warning lists the lines for each kind of missing picture', () => {
  const source = 'flowchart LR\na@{ icon: "a" }\nb@{ img: "b", w: 60 }\nc@{ icon: "c" }'
  const { warnings } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, line }) => [code, line]), [['W_IGNORED', 2], ['W_IGNORED', 3]])
  assert.match(warnings[0].message, /2, 4/)
})

test('an unknown quoted shape points inside the quotes, even after another setting', () => {
  const source = 'flowchart LR\na@{ label: "wrong", shape: "wrong" }'
  const [{ code, range }] = parse(source).diagnostics
  assert.deepEqual([code, range.start, source.slice(range.start, range.end)], ['E_SYNTAX', 41, 'wrong'])
})

test('a brace in a quoted label does not hide the unknown shape on the next line', () => {
  const source = 'flowchart LR\na@{\n  label: "ab}"\n  shape: bad\n}'
  const [{ code, range }] = parse(source).diagnostics
  assert.deepEqual([code, range.line, source.slice(range.start, range.end)], ['E_SYNTAX', 4, 'bad'])
})

test('a short word stays together inside the sloping sides of a hexagon on a phone', async () => {
  const graph = value(parse('flowchart LR\ns{{Prepare}} --> q@{ shape: das, label: "Work" }'))
  const drawing = value(await layout(graph, 328))
  assert.deepEqual(drawing.boxes.find(({ id }) => id === 's').lines, ['Prepare'])
})

test('a page rejects a link in the empty corner above the rounded top of a document', async () => {
  const scene = structuredClone(value(await compile('flowchart LR\na --> d@{ shape: doc }')))
  const { boxes, routes } = scene.layouts.wide
  const { x, y } = boxes[1]
  const [route] = routes
  const [start] = route.points
  for (const [down, accepted] of [[4, true], [0, false]]) {
    route.points = [start, { x, y: y + down }]
    route.distances = [0, Math.hypot(x - start.x, y + down - start.y)]
    assert.equal(encodeScene(scene).ok, accepted)
  }
})
