/** Shape names outside Mermaid's documented groups and settings on more than one part. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLOW_SHAPE_NAMES } from '@mermaid-js/shared/parser/flow'
import { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import { compile } from '@steamfield/relay'
import { encodeScene } from '@steamfield/relay/payload'
import { layout } from '@steamfield/relay/layout'
import { parse } from '@steamfield/relay/source'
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

const draw = async (graph, direction = 'LR') => value(await compile(`flowchart ${direction}\n${graph}`))
const boxesOf = (scene, layout) => Object.fromEntries(scene.layouts[layout].boxes.map((box) => [box.id, box]))

test('a circle beside wider and lower parts keeps its own size, and they keep theirs', async () => {
  const wider = await draw(
    'user[A customer with a rather long name] --> pay[Take the payment]\ngo((Go)) --> pay\n' +
      'pay --> done(((End)))\npay --> mail[Send the receipt by email today]',
  )
  const taller = await draw('pay[Pay] --> yes[Ship]\npay --> wait((Waits for the customer))')
  const alone = await draw('pay[Pay] --> yes[Ship]')
  for (const layout of ['wide', 'compact']) {
    const { go, done } = boxesOf(wider, layout)
    assert.deepEqual([go.w, go.h, done.w, done.h], [64, 64, 72, 72], layout)
    assert.equal(boxesOf(taller, layout).yes.h, boxesOf(alone, layout).yes.h, layout)
  }
})

test('a group’s title fits above a circle without stretching it', async () => {
  const scene = await draw('subgraph g [The parts customers see]\ns((Go))\nend\ns --> b[Pay]')
  const { s } = boxesOf(scene, 'wide')
  const [group] = scene.layouts.wide.groups
  assert.deepEqual([s.w, s.h], [64, 64])
  assert.ok(group.headingX + group.headingWidth <= group.x + group.w)
})

test('a circle with more links than its side has room for grows and stays round, in a single column too', async () => {
  const links = (n) => Array.from({ length: n }, (_, i) => `n${i} --> s`).join('\n')
  for (const graph of [
    links(8) + '\ns((Go))\ns -->|one<br/>two<br/>three<br/>four| s',
    'subgraph g [Group]\ns((Go))\nend\n' + links(15),
  ]) {
    const scene = await draw(graph, 'TB')
    for (const layout of ['wide', 'compact']) {
      const { s } = boxesOf(scene, layout)
      assert.equal(s.w, s.h)
      assert.ok(s.w > 64, 'the circle did not grow')
    }
  }
})

test('two parts with one name are told apart as a queue and a service in the text version', async () => {
  const scene = await draw('a@{ shape: das, label: "Jobs" } --> b[Jobs]\n%%@relay 1\n%%@step go "Go"\n%%@send a -> b "Work"')
  const text = JSON.stringify(scene)
  assert.match(text, /Jobs \(queue, a\)/)
  assert.match(text, /Jobs \(service, b\)/)
})
