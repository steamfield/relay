import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeScene, decodeScene, validateScene, encodeIndex, decodeIndex } from '@steamfield/relay/payload'
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { compile, prepare, renderFigure, renderSvg } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { checkGeometry } from '../dist/payload/geometry.js'
import { value } from './fixtures.mjs'
import { plan } from './gantt-fixtures.mjs'
import scene from './fixtures/scenes/scene.json' with { type: 'json' }
import index from './fixtures/scenes/index.json' with { type: 'json' }

const repair = 'Keep the static explanation and rebuild with a compatible Relay compiler.'
const invalid = (location, message = 'Invalid prepared value.') => ({
  ok: false,
  diagnostics: [{ code: 'E_PAYLOAD', severity: 'error', repair, location, message }],
})
// The recorded pages are from before links had IDs and before a part could open anything but a flowchart.
// Reading one gives each link the ID its parts give it, and each number in `inside` its type.
const typed = (part) => ({ ...part, inside: part.inside ? { type: 'flowchart', count: part.inside } : null })
const asRead = (view) => ({
  ...view,
  edges: view.edges.map((edge) => ({ id: edge.from + '>' + edge.to, ...edge })),
  nodes: view.nodes.map(typed),
  groups: view.groups.map(typed),
})
const success = (value) => ({
  ok: true,
  value: value.views ? { ...value, views: value.views.map(asRead) } : asRead(value),
})

test('a lease and a reversed reply survive serialization without exposing editable data', () => {
  const original = structuredClone(scene)
  const verified = validateScene(original)
  const wire = encodeScene(original)
  original.story.steps[0].checkpoint.lock.detail = 'changed'
  assert.deepEqual(verified, success(scene))
  assert.deepEqual(decodeScene(wire.value), success(scene))
  assert.throws(() => {
    verified.value.story.steps[1].checkpoint.lock.detail = 'changed'
  }, TypeError)
})

test('markup-like text cannot close the inert JSON script', () => {
  const input = { ...scene, summary: '"</script><script>bad()</script>&\u2028\u2029' }
  const wire = encodeScene(input)
  assert.doesNotMatch(wire.value, /[<>&\u2028\u2029]/)
  assert.deepEqual(decodeScene(wire.value), success(input))
})

test('the figure profile binds the wire version before enhancement', () => {
  const output = decodeScene(encodeScene(scene).value, 'different-profile')
  assert.deepEqual(output, invalid('$.metrics', 'Figure and scene metrics differ.'))
})

test('unsupported transport, invalid JSON and UTF-8 byte overflow fail without rendering', () => {
  for (const input of [undefined, {}, null, '🌳'.repeat(524289)])
    assert.deepEqual(decodeScene(input), invalid('$', 'Expected at most 2 MiB of JSON.'))
  assert.deepEqual(decodeIndex('{'), invalid('$', 'Malformed JSON.'))
  assert.deepEqual(decodeScene(''), invalid('$', 'Malformed JSON.'))
})

test('data-only serialization never invokes an accessor and keeps a host failure local', () => {
  const source = {
    ...scene,
    get summary() {
      throw new Error('unexpected read')
    },
  }
  assert.deepEqual(encodeScene(source), invalid('$.summary'))
  const cause = new Error('container removed')
  const proxy = new Proxy(scene, {
    ownKeys() {
      throw cause
    },
  })
  assert.deepEqual(validateScene(proxy), {
    ok: false,
    diagnostics: [
      {
        code: 'E_PAYLOAD',
        severity: 'error',
        location: '$',
        repair,
        message: 'Could not read the prepared data.',
        cause,
      },
    ],
  })
})

const corrupt = [
  ['version', (v) => (v.version = 2), '$.version', 'Unsupported value or version.'],
  ['unknown profile', (v) => (v.metrics = 'other'), '$.metrics', 'Unsupported value or version.'],
  ['source locations', (v) => (v.nodes[0].range = { line: 1 }), '$.nodes[0]', 'Unknown field.'],
  ['invalid shape', (v) => (v.nodes[0].shape = 'image'), '$.nodes[0].shape', 'Unsupported value or version.'],
  ['oversized array', (v) => (v.nodes = Array(25).fill(v.nodes[0])), '$.nodes', 'Invalid array length.'],
  [
    'duplicate box',
    (v) => (v.layouts.compact.boxes[1] = v.layouts.compact.boxes[0]),
    '$.layouts.compact.boxes',
    'Duplicate target.',
  ],
  ['missing route', (v) => (v.layouts.wide.routes = []), '$.layouts.wide.routes', 'Mismatched targets.'],
  [
    'out-of-bounds part',
    (v) => (v.layouts.wide.boxes[0].x = 1200),
    '$.layouts.wide',
    'Outside the prepared layout.',
  ],
  [
    'detached terminal',
    (v) => v.layouts.wide.routes[0].points.reverse(),
    '$.layouts.wide.routes[0]',
    'Route misses its target.',
  ],
  [
    'wrong route length',
    (v) => v.layouts.wide.routes[0].distances[1]++,
    '$.layouts.wide.routes[0].distances',
    'Inconsistent route distance.',
  ],
  ['out-of-bounds row', (v) => (v.nodes[0].rows = ['unknown']), '$.nodes[0]', 'Expected a direct neighbor.'],
  [
    'stale displayed name',
    (v) => (v.layouts.wide.boxes[0].lines = ['Renamed']),
    '$.layouts.wide.boxes[0].lines',
  ],
  [
    'illegal state',
    (v) => (v.story.steps[0].timed[0].writes[0][2] = 'broken'),
    '$.story.steps[0].timed[0].writes[0]',
    'Unsupported value or version.',
  ],
  ['premature arrival', (v) => (v.story.steps[0].timed[0].arrive = 699), '$.story.steps[0].timed[0].arrive'],
  ['bad poster', (v) => (v.story.poster = 400), '$.story.poster'],
  ['paused too early', (v) => (v.story.steps[0].settleAt = 0), '$.story.steps[0].settleAt'],
  [
    'forward reply',
    (v) => (v.story.steps[1].timed[0].transfers[0].reverse = false),
    '$.story.steps[1].timed[0].transfers',
    'Transfer does not match its route.',
  ],
  [
    'refusal acquires lock',
    (v) => (v.story.steps[0].timed[0].transfers[0].tone = 'blocked'),
    '$.story.steps[0].timed[0].writes',
    'A refusal cannot confer ownership.',
  ],
  [
    'double acquisition',
    (v) => (v.story.steps[1].timed[0].writes[1][2] = 'caller'),
    '$.story.steps[1].timed[0].writes',
    'Invalid ownership transition.',
  ],
  [
    'unavailable owner',
    (v) => (v.nodes[1].owners = []),
    '$.story.steps[0].timed[0].writes',
    'Invalid ownership transition.',
  ],
  ['dangling focus', (v) => v.focus[0].nodes.pop(), '$.focus.routes'],
  ['lost text step', (v) => v.transcript.pop(), '$.transcript'],
  ...Object.entries({ state: 'done', detail: '', owner: null }).map(([key, value]) => [
    'checkpoint ' + key,
    (v) => (v.story.steps[1].checkpoint.lock[key] = value),
    '$.story.steps[1].checkpoint',
    'Checkpoint disagrees with preceding writes.',
  ]),
]
for (const [name, change, at, message] of corrupt) {
  test('scene rejects ' + name, () => {
    const altered = structuredClone(scene)
    change(altered)
    assert.deepEqual(encodeScene(altered), invalid(at, message))
    assert.deepEqual(decodeScene(JSON.stringify(altered)), invalid(at, message))
  })
}

test('nonfinite distances cannot pass through JSON coercion', () => {
  const value = structuredClone(scene)
  value.layouts.wide.routes[0].distances[1] = Infinity
  assert.deepEqual(encodeScene(value), invalid('$.layouts.wide.routes[0].distances[1]'))
})

test('a static platform index survives a round trip independently of the scene data', () => {
  assert.deepEqual(decodeIndex(encodeIndex(index).value), success(index))
})

test('paths have room for three characters per byte of escaped Unicode', () => {
  const path = '%F0%9F%93%A6'.repeat(8192)
  const input = { ...scene, path }
  assert.deepEqual(decodeScene(value(encodeScene(input))), success(input))
  assert.deepEqual(encodeScene({ ...scene, path: path + '.a' }), invalid('$.path'))
})

const corruptIndex = [
  ['control in a part ID', (v) => (v.views[0].nodes[0].id = 'a\u0085b'), '$.views[0].nodes[0].id'],
  ['unpaired surrogate in a part ID', (v) => (v.views[0].nodes[0].id = '\ud800'), '$.views[0].nodes[0].id'],
  ['escaped control in a path', (v) => (v.views[0].path = 'shop%00'), '$.views[0].path'],
  ['escaped letter in a path', (v) => (v.views[0].path = '%61'), '$.views[0].path'],
  ['control in link ID', (v) => (v.views[0].edges[0].id = 'a\u0085b'), '$.views[0].edges[0].id'],
  [
    'oversized derived link ID',
    (v) => {
      const [root] = v.views
      root.nodes[0].id = root.edges[0].from = 'a'.repeat(32768)
    },
    '$.views[0].edges[0].id',
  ],
  ['oversize', (v) => (v.views = Array(51).fill(v.views[0])), '$.views', 'Invalid array length.'],
  ['duplicate path', (v) => (v.views[2].path = 'shop.orders'), '$.views[2].path', 'Invalid view path.'],
  ['orphan', (v) => (v.views[1].path = 'shop.missing.orders'), '$.views[1].path', 'Missing earlier parent.'],
  [
    'cycle',
    (v) => (v.views[1].path = 'shop.orders.payclient.orders'),
    '$.views[1].path',
    'Missing earlier parent.',
  ],
  ['extra root', (v) => (v.views[2].path = 'another'), '$.views[2].path', 'Invalid view path.'],
  [
    'foreign figure',
    (v) => (v.views[1].figureId = 'article-two-v1'),
    '$.views[1].figureId',
    'Foreign or reordered figure.',
  ],
  [
    'missing target',
    (v) => (v.views[2].path = 'shop.orders.missing'),
    '$.views[2].path',
    'Invalid view destination.',
  ],
  [
    'boundary destination',
    (v) => (v.views[2].path = 'shop.orders.gateway'),
    '$.views[2].path',
    'Invalid view destination.',
  ],
  [
    'invented boundary',
    (v) => (v.views[1].nodes[1].outside = true),
    '$.views[1].nodes',
    'Incorrect boundary classification.',
  ],
  ['inflated count', (v) => v.views[1].nodes[4].inside++, '$.views', 'Incorrect interior count.'],
]
for (const [name, change, at, message] of corruptIndex) {
  test('index isolates ' + name, () => {
    const altered = structuredClone(index)
    change(altered)
    assert.deepEqual(encodeIndex(altered), invalid(at, message))
    assert.deepEqual(decodeIndex(JSON.stringify(altered)), invalid(at, message))
    assert.deepEqual(decodeIndex(JSON.stringify(index)), success(index))
  })
}

test('a group opens with its adjacent external parts at the boundary', () => {
  const tree = {
    scope: 'article',
    version: 1,
    views: [
      {
        path: 'bank',
        title: 'Bank',
        figureId: 'article-v0',
        nodes: ['a', 'b', 'c'].map((id) => ({ id, outside: false, inside: 0 })),
        groups: [{ id: 'cluster', inside: 1, nodes: ['a', 'b'] }],
        edges: [
          { from: 'a', to: 'b' },
          { from: 'b', to: 'c' },
        ],
      },
      {
        path: 'bank.cluster',
        title: 'Cluster',
        figureId: 'article-v1',
        nodes: [
          { id: 'a', outside: false, inside: 0 },
          { id: 'c', outside: true, inside: 0 },
        ],
        groups: [],
        edges: [{ from: 'c', to: 'a' }],
      },
    ],
  }
  assert.deepEqual(decodeIndex(encodeIndex(tree).value), success(tree))
  tree.views[1].nodes[0].outside = true
  assert.deepEqual(encodeIndex(tree), invalid('$.views[1].nodes', 'Incorrect boundary classification.'))
})

test('owner-only changes still require the affected route in compact focus', () => {
  const ownerOnly = structuredClone(scene)
  for (const step of ownerOnly.story.steps) {
    step.timed[0].transfers = []
    step.settleAt = step.timed[0].arrive = step.start
  }
  for (const line of ownerOnly.transcript) line.events.shift()
  for (const layout of Object.values(ownerOnly.layouts)) delete layout.routes[0].messages
  ownerOnly.story.poster = 0
  assert.deepEqual(decodeScene(encodeScene(ownerOnly).value), success(ownerOnly))
  ownerOnly.focus[0].routes = []
  assert.deepEqual(
    encodeScene(ownerOnly),
    invalid('$.story.steps[0].timed[0].writes', 'Ownership route is missing from focus.'),
  )
})

test('a reply can travel back along a named link even with a separate return link', async () => {
  const source = 'flowchart LR\na --> b\nb --> a\n%%@relay 1\n%%@step go "Go"\n%%@send b -> a "Paid"'
  const view = structuredClone(value(parse(source)))
  view.edges[0].id = 'pay'
  const [sent] = view.story.steps[0].timed[0].transfers
  sent.key = 'pay'
  sent.reverse = true
  const prepared = value(await prepare(view))
  assert.deepEqual(prepared.focus, [{ nodes: ['a', 'b'], routes: ['pay'], steps: ['go'] }])
  assert.deepEqual(value(decodeScene(value(encodeScene(prepared)))), prepared)
})

test('a delivery cannot use a link that ends at another part', async () => {
  const source = 'flowchart LR\na --> b\nb --> c\n%%@relay 1\n%%@step go "Go"\n%%@send a -> b "Pay"\n%%@state c running'
  const prepared = structuredClone(value(await prepare(value(parse(source)))))
  prepared.story.steps[0].timed[0].transfers[0].to = 'c'
  assert.deepEqual(
    validateScene(prepared),
    invalid('$.story.steps[0].timed[0].transfers', 'Transfer does not match its route.'),
  )
})

test('a named link with text of its own plays like any other', async () => {
  const source = 'flowchart LR\na -->|hello| b\n%%@relay 1\n%%@step go "Go"\n%%@send a -> b "Pay"'
  const parsed = value(parse(source))
  const expected = value(await prepare(parsed)).layouts
  const view = structuredClone(parsed)
  view.edges[0].id = view.story.steps[0].timed[0].transfers[0].key = 'pay'
  const prepared = value(await prepare(view))
  for (const name of ['wide', 'compact']) {
    const [plain] = expected[name].routes
    assert.deepEqual(prepared.layouts[name].routes, [{ ...plain, key: 'pay' }])
  }
  assert.equal(renderSvg(prepared).ok, true)
})

test('a holder without a link to the resource is refused at the resource', async () => {
  const source = 'flowchart LR\na --> b --> c\n%%@relay 1\n%%@step go "Go"\n%%@owner b a'
  const view = structuredClone(value(parse(source)))
  view.edges.shift()
  assert.deepEqual(await prepare(view), invalid('$.nodes[1]', 'Expected a direct neighbor.'))
})

test('a hold highlights only the link from the owner when both directions exist', async () => {
  const source = 'flowchart LR\nb --> a\na --> b\n%%@relay 1\n%%@step go "Go"\n%%@owner b a'
  const view = structuredClone(value(parse(source)))
  view.edges[0].id = 'reply'
  view.edges[1].id = 'request'
  const prepared = value(await prepare(view))
  assert.deepEqual(prepared.focus, [{ nodes: ['b', 'a'], routes: ['request'], steps: ['go'] }])
  const svg = value(renderSvg(prepared))
  assert.deepEqual(
    [...svg.matchAll(/data-terminal="([^"]+)" data-outcome="([^"]+)"/g)].map((match) => match.slice(1)),
    [['reply', 'rest'], ['request', 'held']],
  )
})

test('the explorer opens a figure whose named link matches its index', async (t) => {
  const markdown = '~~~mermaid\nflowchart LR\na --> b\n%%@relay 1\n%%@view shop "Shop"\n~~~'
  const [root] = structuredClone(value(compileDocument(markdown)).roots)
  const [entry] = root.index.views
  entry.edges[0].id = root.views[0].edges[0].id = 'pay'
  const figure = value(renderFigure(value(await prepare(root.views[0])), { instanceId: entry.figureId }))
  const wire = value(encodeIndex(root.index))
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  await page.setContent(
    `<section data-relay-root="${root.id}">${figure}` +
      `<script type="application/json" data-relay-index>${wire}</script></section>`,
  )
  const bundle = await build({
    entryPoints: ['@steamfield/relay/explorer'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const opened = await page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    return mounted.ok ? mounted.value.current() : mounted.diagnostics
  })
  assert.equal(opened, 'shop')
})

test('a part on a loop is refused as its own owner or row', async () => {
  const view = structuredClone(value(parse('flowchart LR\na --> a\na --> b\n%%@relay 1\n%%@step go "Go"\n%%@state a done')))
  for (const list of ['owners', 'rows']) {
    const changed = structuredClone(view)
    changed.nodes[0][list] = ['a']
    assert.deepEqual(await prepare(changed), invalid('$.nodes[0]', 'Expected a direct neighbor.'), list)
  }
})

test('link text with a combining accent can be published', async () => {
  const scene = value(await compile('flowchart LR\na -->|Cafe\u0301| b'))
  assert.equal(value(decodeScene(value(encodeScene(scene)))).edges[0].label, 'Cafe\u0301')
})

test('prepared text keeps every break its author wrote, up to five lines on a link', async () => {
  const scene = value(await compile('flowchart LR\na[Front<br/>desk] -->|Line<br/>two| b'))
  const refused = (change) => {
    const copy = structuredClone(scene)
    change(copy)
    return !encodeScene(copy).ok
  }
  assert.equal(refused(() => {}), false)
  assert.ok(refused(({ layouts }) => delete layouts.wide.routes[0].label.lines))
  assert.ok(refused(({ layouts }) => (layouts.wide.routes[0].label.lines = ['Linetwo', ''])))
  assert.ok(refused(({ layouts }) => (layouts.wide.boxes[0].lines = ['Frontdesk'])))
  assert.ok(refused(({ edges, layouts }) => {
    edges[0].label = 'a\nb\nc\nd\ne\nf'
    for (const { routes } of Object.values(layouts)) routes[0].label.lines = ['ab', 'c', 'd', 'e', 'f']
  }))
})

test('a plan with links has none in its drawing, and any other diagram draws every one', () => {
  const { plan: rows, ...unplanned } = plan.wide
  assert.doesNotThrow(() => checkGeometry(plan.wide, plan.view, '$'))
  assert.throws(() => checkGeometry(unplanned, plan.view, '$'), { location: '$.routes' })
  const drawn = { key: 'provider>old', points: [], label: null, distances: [] }
  assert.throws(() => checkGeometry({ ...plan.wide, routes: [drawn] }, plan.view, '$'), { location: '$.routes' })
})
