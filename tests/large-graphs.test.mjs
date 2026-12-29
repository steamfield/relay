/** Larger flowcharts without stories, from the first excess token to both published layouts. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { compile } from '@steamfield/relay'
import { layout } from '@steamfield/relay/layout'
import { decodeIndex, decodeScene, encodeIndex, encodeScene, validateScene } from '@steamfield/relay/payload'
import { prepareDocument } from '@steamfield/relay/publish'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import { clear } from './geometry.mjs'

const lines = (count, make) => Array.from({ length: count }, (_, i) => make(i)).join('\n')
const parts = (count) => lines(count, (i) => 'p' + i)
const groups = (count) => lines(count, (i) => `subgraph g${i}[Group]\np${i}\nend`)
const links = (count) => lines(count, (i) => `p${Math.floor(i / 11)} --> q${i % 11}`)
const chain = (count, long = 0) => lines(count - 1, (i) => `p${i} ${i < long ? '--->' : '-->'} p${i + 1}`)
const nested = lines(4, (i) =>
  lines(4, (j) => `subgraph g${i}${j}[Tier ${j}]\np${i}${j}`) + '\nend'.repeat(4))
const fan = (count) => lines(count, (i) => 'hub --> p' + i)

const chart = (body) => 'flowchart LR\n' + body
const story = '\n%%@relay 1\n%%@step act "Start"'
const fence = (body, path) =>
  ['~~~mermaid', chart(body), '%%@relay 1', '%%@view ' + path, '~~~', ''].join('\n')

// Twelve services have workers. The last four take events directly. 72 local links and 28 between teams.
function system() {
  const teams = [
    'Catalog', 'Search', 'Cart', 'Checkout', 'Orders', 'Payments', 'Fraud', 'Billing',
    'Stock', 'Shipping', 'Returns', 'Refunds', 'Mail', 'Reports', 'Metrics', 'Audit',
  ]
  return lines(16, (i) => [
    `subgraph team${i}[${teams[i]}]`,
    `api${i}[${teams[i]} service] --> db${i}[(Store)]`,
    `api${i} --> jobs${i}[Queue]`,
    i < 12 ? `api${i} --> worker${i}` : `jobs${i} --> db${i}`,
    ...(i < 12 ? [`jobs${i} --> worker${i}[Worker] --> db${i}`] : []),
    'end',
    ...(i < 15 ? [`api${i} --> api${i + 1}`] : []),
    ...(i < 13 ? [`jobs${i} --> api${i + 3}`] : []),
  ].join('\n'))
}

for (const [name, body, line, token] of [
  ['61st part', parts(61), 62, 'p60'],
  ['101st link', links(101), 102, '-->'],
  ['17th group', groups(17), 50, 'subgraph g16[Group]'],
  ['25th part with a story', parts(25) + story, 26, 'p24'],
  ['41st link with a story', links(41) + story, 42, '-->'],
  ['seventh group with a story', groups(7) + story, 20, 'subgraph g6[Group]'],
  ['25th part of the full system with a story', system() + story, 44, 'jobs5'],
]) {
  test('the ' + name + ' gets a limit error and a repair', () => {
    const source = chart(body)
    const result = parse(source)
    assert.equal(result.ok, false)
    const [{ code, severity, repair, range }] = result.diagnostics
    assert.deepEqual([code, severity, range.line, source.slice(range.start, range.end)],
      ['E_LIMIT', 'error', line, token])
    assert.ok(repair.trim())
  })
}

async function publish(markdown) {
  const { roots, diagnostics } = value(await prepareDocument(markdown, { strict: true }))
  assert.equal(roots.length, 1, JSON.stringify(diagnostics))
  return { root: roots[0], crowded: diagnostics.filter((d) => d.code === 'W_CROWDED') }
}

function warning(markdown, crowded, line, count) {
  assert.equal(crowded.length, 1)
  const [{ severity, range, message, repair }] = crowded
  assert.deepEqual([severity, range.line, markdown.slice(range.start, range.end)],
    ['warning', line, 'flowchart LR'])
  assert.ok(message.includes(count + ' parts'), message)
  assert.match(message + ' ' + repair, /move .*inside another part/i)
}

test('24 parts have no crowded warning', async () => {
  const { crowded } = await publish(fence(chain(24), 'pipeline "Pipeline"'))
  assert.deepEqual(crowded, [])
})

test('25 parts get one crowded warning on the header and advice to move parts inside another', async () => {
  const markdown = fence(chain(25), 'pipeline "Pipeline"')
  warning(markdown, (await publish(markdown)).crowded, 2, 25)
})

const childSource = fence('shop', 'site "Site"') + fence(system(), 'site.shop')
let compiled, published
const largest = () => compiled ??= compile(chart(system())).then(value)
const connected = () => published ??= publish(childSource)

test('the crowded warning belongs to the header of the large child', async () => {
  warning(childSource, (await connected()).crowded, 8, 60)
})

function bounded({ wide, compact }) {
  // At 1088 the dense plans have three bound-4 choices. At 328 only the reserved one remains.
  assert.ok(wide.solves <= 3, 'wide solves: ' + wide.solves)
  assert.ok(compact.solves <= 1, 'phone solves: ' + compact.solves)
}

for (const [where, read] of [
  ['on its own', largest],
  ['inside another part', async () => (await connected()).root.views[1].scene],
]) {
  test('the full system keeps parts clear and every link attached ' + where, async () => {
    const scene = await read()
    assert.deepEqual([scene.nodes.length, scene.edges.length, scene.groups.length], [60, 100, 16])
    for (const drawing of Object.values(scene.layouts)) {
      clear(scene, drawing)
      for (const [i, a] of drawing.groups.entries())
        for (const b of drawing.groups.slice(i + 1))
          assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
            a.id + ' overlaps ' + b.id)
    }
  })

  test('a large view stays within the cheaper plans ' + where, async () => {
    bounded((await read()).layouts)
  })
}

for (const [what, body, edges] of [
  ['60 parts without links', parts(60), 0],
  ['one part with 59 outgoing links', fan(59), 59],
]) {
  test('both layouts draw ' + what, async () => {
    const scene = value(await compile(chart(body)))
    assert.deepEqual([scene.nodes.length, scene.edges.length], [60, edges])
    bounded(scene.layouts)
    for (const drawing of Object.values(scene.layouts)) clear(scene, drawing)
  })
}

test('16 groups keep their four levels in both drawings', async () => {
  const scene = value(await compile(chart(nested)))
  assert.equal(scene.groups.length, 16)
  for (const { groups } of Object.values(scene.layouts)) {
    assert.equal(groups.length, 16)
    for (let i = 0; i < 4; i++) {
      const tier = (j) => groups.find((g) => g.id === `g${i}${j}`)
      for (let j = 1; j < 4; j++) {
        const inner = tier(j)
        const outer = tier(j - 1)
        assert.ok(inner.x >= outer.x && inner.x + inner.w <= outer.x + outer.w)
        assert.ok(inner.y >= outer.y && inner.y + inner.h <= outer.y + outer.h)
      }
    }
  }
})

test('a long pipeline with returns reads from the first stage to the last', async () => {
  const returns = lines(20, (i) => `p${49 - i} --> p${i}`)
  const scene = value(await compile(chart(chain(50) + '\n' + returns)))
  for (const drawing of Object.values(scene.layouts)) {
    clear(scene, drawing)
    const top = (i) => drawing.boxes.find(({ id }) => id === 'p' + i).y
    for (let i = 1; i < 50; i++) assert.ok(top(i - 1) < top(i), 'stage ' + i)
  }
})

test('ten extra layers cost no visible parts and a chain stops at the first fit', async () => {
  const scene = value(await compile(chart(chain(60, 10))))
  assert.deepEqual([scene.nodes.length, scene.edges.length], [60, 59])
  for (const drawing of Object.values(scene.layouts)) {
    assert.ok(drawing.solves <= 1)
    clear(scene, drawing)
  }
  const y = (i) => scene.layouts.wide.boxes.find((box) => box.id === 'p' + i).y
  const ordinary = y(11) - y(10)
  for (let i = 0; i < 10; i++) assert.ok(y(i + 1) - y(i) > ordinary)
})

test('the complete system survives scene validation and serialization', async () => {
  const scene = await largest()
  assert.deepEqual(value(validateScene(scene)), scene)
  assert.deepEqual(value(decodeScene(value(encodeScene(scene)))), scene)
})

async function publishedIndex() {
  const { root } = await connected()
  return value(decodeIndex(root.html.match(/data-relay-index>([^<]+)/)[1]))
}

test('the published index opens all 60 parts from their parent', async () => {
  const index = await publishedIndex()
  const [parent, child] = index.views
  assert.deepEqual(parent.nodes[0].inside, { type: 'flowchart', count: 60 })
  assert.deepEqual([child.path, child.nodes.length, child.edges.length, child.groups.length],
    ['site.shop', 60, 100, 16])
  assert.deepEqual(value(decodeIndex(value(encodeIndex(index)))), index)
})

function refused(result, location) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_PAYLOAD'])
  assert.equal(result.diagnostics[0].cause, undefined)
  if (location) assert.equal(result.diagnostics[0].location, location)
}

// Keep IDs and group membership valid so that the cap alone can reject the index entry.
function exceed(view, field) {
  const extra = { ...view[field][0], id: 'extra' }
  if (field === 'nodes' && 'group' in extra) extra.group = null
  if (field === 'groups') {
    const id = view.groups[0].nodes.pop()
    extra.nodes = [id]
    const part = view.nodes.find((node) => node.id === id)
    if ('group' in part) part.group = extra.id
  }
  view[field].push(extra)
}

// The array itself must fail, before a mismatched drawing or a stale parent count could reject it.
for (const [what, field] of [['61 parts', 'nodes'], ['101 links', 'edges'], ['17 groups', 'groups']]) {
  test('a published scene refuses ' + what, async () => {
    const scene = structuredClone(await largest())
    exceed(scene, field)
    refused(validateScene(scene), '$.' + field)
    refused(encodeScene(scene), '$.' + field)
    refused(decodeScene(JSON.stringify(scene)), '$.' + field)
  })

  test('the index refuses a view with ' + what, async () => {
    const index = structuredClone(await publishedIndex())
    exceed(index.views[1], field)
    refused(encodeIndex(index), '$.views[1].' + field)
    refused(decodeIndex(JSON.stringify(index)), '$.views[1].' + field)
  })
}

// Give a valid still a pause with an idle checkpoint for exactly its own parts.
async function withStory(body) {
  const scene = value(await compile(chart(body)))
  const { story: pause, focus, transcript } = structuredClone(value(await compile(chart('p0' + story))))
  for (const { id } of scene.nodes) pause.steps[0].checkpoint[id] = { state: 'idle', owner: null, detail: '' }
  return { ...scene, story: pause, focus, transcript }
}

for (const [what, body] of [['25 parts', parts(25)], ['41 links', links(41)], ['seven groups', groups(7)]]) {
  let altered
  const read = () => altered ??= withStory(body)

  test('layout refuses a story with ' + what + ' even when passed a resolved view', async () => {
    const result = await layout(await read(), 1088)
    assert.equal(result.ok, false)
    assert.deepEqual(result.diagnostics.map((d) => d.code), ['E_LAYOUT'])
  })

  test('a still with ' + what + ' cannot acquire a story on the wire', async () => {
    const scene = await read()
    refused(validateScene(scene))
    refused(encodeScene(scene))
    refused(decodeScene(JSON.stringify(scene)))
  })
}

// Both layouts on scaffold a0d211c2, with cycles broken depth first. Solve counts are bookkeeping, not pixels.
for (const [what, body, hash] of [
  ['22 parts and 40 links', links(40) + '\n' + lines(7, (i) => 'z' + i),
    '96b75618f96ea9ca4ec37a36a0f76d1d5a6f705a39122d27cea44f450219656a'],
  ['23 parts with cycles', lines(40, (i) => 'p' + (i % 23) + ' --> p' + ((i * 7 + 3) % 23)),
    'ca90f66d9f2f3f200a192fa8f2772492694df844ecb629f3e65c024153f96199'],
  ['24 parts in a fan', fan(23),
    '7003f1ab5700148a34e890c9639d19ec80ca4057e54e22c6cbd27b8384445dfc'],
]) {
  test(what + ' keep their geometry', async () => {
    const { layouts } = value(await compile(chart(body)))
    const geometry = JSON.stringify(layouts, (key, field) => key === 'solves' ? undefined : field)
    assert.equal(createHash('sha256').update(geometry).digest('hex'), hash)
  })
}
