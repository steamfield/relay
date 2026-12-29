/** Moving parts of a flowchart into a diagram of their own, and the moves that are refused. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkMarkdown, extractParts } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { value } from './fixtures.mjs'

const dense = readFileSync(new URL('fixtures/complex-systems/dense.md', import.meta.url), 'utf8')
const fence = (graph, ...commands) => ['```mermaid', graph, ...commands, '```', ''].join('\n')
const shop = (...lines) => fence('flowchart LR\n' + lines.join('\n'), '%%@relay 1', '%%@view shop "Shop"')
const compiled = (markdown, options) => value(compileDocument(markdown, { mode: 'warn', ...options }))
const move = (markdown, view, parts, into, { root = 0, ...options } = {}) =>
  extractParts(compiled(markdown, options), { root, view, parts, into: typeof into === 'string' ? { id: into } : into })
const moved = (...args) => value(move(...args))

/** Every view of a document, with its parts and its links as an author would say them. */
function views(markdown) {
  return Object.fromEntries(compiled(markdown).roots.flatMap(({ views }) => views).map(({ path, nodes, edges }) => [
    path,
    {
      parts: nodes.map(({ id }) => id).sort(),
      links: edges.map(({ from, to, label }) => `${from} > ${to}${label && ': ' + label}`).sort(),
    },
  ]))
}

/** Every error as its code and the source it points at. */
function refusal(markdown, ...args) {
  const result = move(markdown, ...args)
  assert.equal(result.ok, false)
  assert.deepEqual(Object.keys(result), ['ok', 'diagnostics'])
  const [{ code, message, repair, range }] = result.diagnostics
  assert.ok(message && repair)
  return [code, range && markdown.slice(range.start, range.end)]
}

test('three parts of a crowded system move into one, with every link still there', async () => {
  const { markdown, view, crossing, merged } = moved(dense, 'commerce', ['ship', 'retry', 'dead'], { id: 'dispatch', label: 'Dispatch' })
  assert.equal(view, 'commerce.dispatch')
  assert.deepEqual(merged, [])
  assert.deepEqual(
    crossing.map(({ from, to, label, now }) => [from, to, label, now.from, now.to]).sort(),
    [
      ['bus', 'ship', '', 'bus', 'dispatch'],
      ['dead', 'bus', 'Replay', 'dispatch', 'bus'],
      ['ship', 'api', 'Fulfilled', 'dispatch', 'api'],
      ['ship', 'carrier', 'Dispatch', 'dispatch', 'carrier'],
    ],
  )
  const { commerce, 'commerce.dispatch': inside } = views(markdown)
  assert.deepEqual(commerce.links.filter((link) => link.includes('dispatch')), [
    'bus > dispatch', 'dispatch > api: Fulfilled', 'dispatch > bus: Replay', 'dispatch > carrier: Dispatch',
  ])
  assert.deepEqual(inside.parts, ['api', 'bus', 'carrier', 'dead', 'retry', 'ship'])
  assert.deepEqual(inside.links, [
    'bus > ship', 'dead > bus: Replay', 'retry > dead: Exhausted', 'retry > ship: Backoff',
    'ship > api: Fulfilled', 'ship > carrier: Dispatch', 'ship > retry: Failed',
  ])
  const [root] = compiled(markdown).roots
  assert.equal(root.views[0].nodes.find(({ id }) => id === 'dispatch').group, 'jobs')
  const { valid, findings } = value(await checkMarkdown(markdown))
  assert.equal(valid, true)
  const before = new Set(value(await checkMarkdown(dense)).findings.map(({ code }) => code))
  for (const { code, severity } of findings) {
    assert.notEqual(severity, 'error')
    assert.ok(before.has(code), code)
  }
  assert.doesNotMatch(markdown, /^[ \t]*(bus|api|carrier)[ \t]*$/m)
  const [overview] = compiled(markdown).blocks
  assert.ok(overview.body.indexOf('bus --> dispatch') > overview.body.lastIndexOf('end'))
})

test('every line that names no moved part stays as it was written', () => {
  const { markdown, edits } = moved(dense, 'commerce', ['ship', 'retry', 'dead'], { id: 'dispatch', label: 'Dispatch' })
  const after = markdown.split('\n')
  let from = 0
  for (const line of dense.split('\n').filter((line) => !/\b(ship|retry|dead)\b/.test(line))) {
    const at = after.indexOf(line, from)
    assert.ok(at >= 0, line)
    from = at + 1
  }
  for (const [i, { range }] of edits.entries()) assert.ok(i === 0 || edits[i - 1].range.end <= range.start)
})

test('a whole group gives the new part its title', () => {
  const { markdown, view } = moved(dense, 'commerce', ['jobs'], 'work')
  assert.equal(view, 'commerce.work')
  const { views: [parent, inside] } = compiled(markdown).roots[0]
  assert.equal(parent.nodes.find(({ id }) => id === 'work').label, 'Background work')
  assert.ok(!parent.groups.some(({ id }) => id === 'jobs'))
  assert.ok(!inside.groups.some(({ id }) => id === 'jobs'))
})

test('a chain that mixes moved and unmoved parts is written link by link', () => {
  const { markdown } = moved(shop('a[A] & b[B] -->|Go| c[C] --> d[(D)]', 'd -.-> e[E]'), 'shop', ['b', 'c'], 'x')
  assert.deepEqual(views(markdown), {
    shop: { parts: ['a', 'd', 'e', 'x'], links: ['a > x: Go', 'd > e', 'x > d'] },
    'shop.x': { parts: ['a', 'b', 'c', 'd'], links: ['a > c: Go', 'b > c: Go', 'c > d'] },
  })
})

test('parts from two groups go to the group around both', () => {
  const source = shop('subgraph all[All]', 'subgraph one[One]', 'a[A] --> b[B]', 'end', 'subgraph two[Two]', 'c[C] --> d[D]', 'end', 'end', 'b --> c')
  const { views: [parent] } = compiled(moved(source, 'shop', ['b', 'c'], 'x').markdown).roots[0]
  assert.equal(parent.nodes.find(({ id }) => id === 'x').group, 'all')
})

test('identical links without a label become one, and any other pair stays two', () => {
  const same = moved(shop('a --> b', 'a --> c', 'b --> c'), 'shop', ['b', 'c'], 'x')
  assert.deepEqual(same.merged, [{ from: 'a', to: 'x', count: 2 }])
  assert.deepEqual(views(same.markdown).shop.links, ['a > x'])
  const labeled = moved(shop('a --> b', 'a -->|Later| c', 'b --> c'), 'shop', ['b', 'c'], 'x')
  assert.deepEqual([labeled.merged, views(labeled.markdown).shop.links], [[], ['a > x', 'a > x: Later']])
  const dotted = moved(shop('a --> b', 'a -.-> c', 'b --> c'), 'shop', ['b', 'c'], 'x')
  assert.deepEqual([dotted.merged, views(dotted.markdown).shop.links], [[], ['a > x', 'a > x']])
})

test('a link that ends on a chosen group ends on the new part', () => {
  const source = shop('subgraph g[Jobs]', 'b[B] --> c[C]', 'end', 'a[A] -->|Start| g')
  const { markdown, crossing } = moved(source, 'shop', ['g'], 'x')
  assert.deepEqual(views(markdown), {
    shop: { parts: ['a', 'x'], links: ['a > x: Start'] },
    'shop.x': { parts: ['b', 'c'], links: ['b > c'] },
  })
  assert.deepEqual(crossing, [{ from: 'a', to: 'g', label: 'Start', now: { from: 'a', to: 'x' } }])
})

test('a link between a group and its own member has nowhere to move', () => {
  const source = shop('subgraph g[Jobs]', 'b --> c', 'end', 'g -->|Start| b', 'a')
  assert.deepEqual(refusal(source, 'shop', ['g'], 'x'), ['E_CONFLICT', '-->|Start|'])
})

test('the chosen group sets the direction inside and nested groups keep theirs', () => {
  const source = shop('subgraph g[Jobs]', 'direction TB', 'subgraph h[Queue]', 'direction RL',
    'b --> c', 'end', 'end', 'a --> g')
  const [parent, inside] = compiled(moved(source, 'shop', ['g'], 'x').markdown).roots[0].views
  assert.deepEqual([parent.direction, inside.direction, inside.groups[0].direction], ['LR', 'TB', 'RL'])
})

test('comments inside a chain stay above the rewritten statement', () => {
  const source = shop('a[A] -->', '  %% why', '  %% what follows', 'b --> c')
  const { markdown } = moved(source, 'shop', ['b'], 'x')
  assert.match(markdown, /%% why\n\s*%% what follows\n\s*a\[A\]/)
  assert.equal(markdown.match(/%% why/g).length, 1)
})

test('a named link that would lose its color inside stops the edit at the connector', () => {
  const source = shop('a e1@--> b', 'b --> c', 'classDef hot stroke:#f00', 'class e1 hot')
  assert.deepEqual(refusal(source, 'shop', ['b'], 'x'), ['E_CONFLICT', 'e1@-->'])
})

test('an invisible crossing keeps its spacing in the parent without adding a neighbor', () => {
  const { markdown } = moved(shop('db ~~~ jobs', 'jobs --> q'), 'shop', ['jobs', 'q'], 'x')
  const [parent, inside] = compiled(markdown).roots[0].views
  assert.deepEqual(parent.spacers, [{ from: 'db', to: 'x', length: 1 }])
  assert.equal(inside.spacers, undefined)
  assert.deepEqual(views(markdown)['shop.x'], { parts: ['jobs', 'q'], links: ['jobs > q'] })
})

test('spaces around a new name are trimmed', () => {
  const { markdown } = moved(shop('a --> b'), 'shop', ['b'], { id: 'x', label: '  Orders  ' })
  const [parent] = compiled(markdown).roots[0].views
  assert.equal(parent.nodes.find(({ id }) => id === 'x').label, 'Orders')
})

test('only the bare mention that keeps a part in its group stays', () => {
  const source = shop('subgraph g[Group]', 'a --> b', 'a --> c', 'd --> b', 'end', 'd[Depot]')
  const { markdown } = moved(source, 'shop', ['b'], 'x')
  const { roots, blocks } = compiled(markdown)
  assert.doesNotMatch(blocks[0].body, /^a$/m)
  assert.match(blocks[0].body, /^d$/m)
  const depot = roots[0].views[0].nodes.find(({ id }) => id === 'd')
  assert.deepEqual([depot.label, depot.group], ['Depot', 'g'])
})

test('a kind moves with its part', () => {
  const source = fence('flowchart LR\na --> b --> c', '%%@relay 1', '%%@view shop "Shop"', '%%@kind b worker')
  const [parent, inside] = compiled(moved(source, 'shop', ['b'], 'x').markdown).roots[0].views
  assert.equal(inside.nodes.find(({ id }) => id === 'b').kind, 'worker')
  assert.notEqual(parent.nodes.find(({ id }) => id === 'x').kind, 'worker')
})

test('Windows lines, quoted names and brackets survive', () => {
  const source = shop('a["Say #quot;hi#quot; (now)"] --> b[["Jobs [all]"]]', 'b --> c{{"Ready?"}}').replaceAll('\n', '\r\n')
  const { markdown } = moved(source, 'shop', ['b', 'c'], { id: 'x', label: 'Jobs "all" [new]' })
  assert.ok(!/[^\r]\n/.test(markdown))
  const [parent, inside] = compiled(markdown).roots[0].views
  const label = (view, id) => view.nodes.find((node) => node.id === id).label
  assert.deepEqual([label(parent, 'x'), label(inside, 'b'), label(inside, 'c')], ['Jobs "all" [new]', 'Jobs [all]', 'Ready?'])
})

test('an unnamed parent among other diagrams gets a name, and the diagram after it stays its own', () => {
  const other = fence('flowchart LR\np --> q')
  const { markdown, view } = moved(other + '\nText.\n\n' + fence('flowchart LR\na --> b --> c') + '\n' + other, 'diagram', ['b'], 'x', { root: 1 })
  const { roots } = compiled(markdown)
  assert.equal(view, 'system.x')
  assert.equal(roots[1].views[0].title, 'System')
  assert.deepEqual(roots.map(({ views }) => views.map(({ path }) => path)), [['diagram'], [view.split('.')[0], view], ['diagram']])
  assert.ok(markdown.startsWith(other + '\nText.\n') && markdown.endsWith('\n' + other))
})

test('an unnamed parent uses its title and the next free number', () => {
  const first = fence('flowchart LR\np --> q', '%%@relay 1', '%%@view order-flow "Other"')
  const source = first + '\n' + fence('---\ntitle: Order Flow\n---\nflowchart LR\na --> b', '%%@relay 1')
  const { markdown, view } = moved(source, 'diagram', ['b'], 'x', { root: 1 })
  assert.equal(view, 'order-flow2.x')
  assert.equal(compiled(markdown).roots[1].views[0].title, 'Order Flow')
})

const story = ['%%@step go "Go"', '%%@send a -> b "Go"']
const named = (...commands) => fence('flowchart LR\na --> b --> c', '%%@relay 1', '%%@view shop "Shop"', ...commands)
for (const [what, source, parts, into, expected, options] of [
  ['a step that names a moved part', named(...story), ['b'], 'x', ['E_CONFLICT', 'b']],
  ['a style of a moved part', shop('a --> b --> c', 'style b fill:#f00'), ['b'], 'x', ['E_CONFLICT', 'b']],
  ['a class of a moved part', shop('a --> b --> c', 'classDef hot fill:#f00', 'class b hot'), ['b'], 'x', ['E_CONFLICT', 'b']],
  ['a moved part with a diagram inside', named() + '\n' + fence('flowchart LR\nd --> e', '%%@relay 1', '%%@view shop.b'), ['b'], 'x', ['E_CONFLICT', 'b']],
  ['another view that draws a moved part', named() + '\n' + fence('flowchart LR\nb --> e', '%%@relay 1', '%%@view shop.c'), ['b'], 'x', ['E_CONFLICT', 'b']],
  ['a style by a link’s number', shop('a --> b --> c', 'linkStyle 0 stroke:#f00'), ['b'], 'x', ['E_CONFLICT', '0']],
  ['every part', named(), ['a', 'b', 'c'], 'x', ['E_INPUT', undefined]],
  ['no part', named(), [], 'x', ['E_INPUT', undefined]],
  ['a part that isn’t there', named(), ['nope'], 'x', ['E_REFERENCE', undefined]],
  ['a view that isn’t there', named(), ['b'], 'x', ['E_REFERENCE', undefined], { view: 'shop.nope' }],
  ['an ID in use', named(), ['b'], 'c', ['E_CONFLICT', 'c']],
  ['a malformed ID', named(), ['b'], 'two words', ['E_INPUT', undefined]],
  ['an embedded parent', shop('mermaid part["Inside"] {', 'flowchart LR', 'a --> b --> c', '}'),
    ['b'], 'x', ['E_UNSUPPORTED', 'part'], { view: 'shop.part' }],
  ['a diagram in a quote', named().replace(/^(?=.)/gm, '> '), ['b'], 'x', ['E_UNSUPPORTED', undefined]],
  ['a diagram in a list', '- One\n\n' + named().replace(/^(?=.)/gm, '  '), ['b'], 'x', ['E_UNSUPPORTED', undefined]],
  ['a sequence', fence('sequenceDiagram\n%%@relay 1\n%%@view shop "Shop"\na->>b: Hi\nb->>c: Yo'), ['b'], 'x', ['E_UNSUPPORTED', undefined]],
  ['every member of a group', shop('subgraph g[Jobs]', 'b --> c', 'end', 'a --> b'), ['b', 'c'], 'x', ['E_CONFLICT', 'g']],
  ['a diagram with an error inside it', named() + '\n' + fence('flowchart LR\nd --> e', '%%@relay 1', '%%@view shop.a', '%%@kind nope store'), ['b'], 'x', ['E_REFERENCE', 'nope']],
])
  test(`${what} is refused with the place`, () => {
    const [code, at] = refusal(source, options?.view ?? 'shop', parts, into)
    assert.equal(code, expected[0])
    if (expected[1] !== undefined) assert.equal(at, expected[1])
  })

test('a plan that names a moved part is refused', () => {
  const plan = fence('gantt\nsection Work\nMove it :move, 2027-01-04, 5d', '%%@relay 1', '%%@view plan "Plan"', '%%@changes move shop.b')
  const source = named() + '\nText.\n\n' + plan
  assert.equal(compiled(source).roots.length, 2)
  assert.deepEqual(refusal(source, 'shop', ['b'], 'x'), ['E_CONFLICT', 'b'])
})

test('the drawing inside starts where a reader comes in, and nested groups keep their parts', async () => {
  const source = shop('bus --> ship', 'subgraph g[Work]', 'subgraph h[Retries]', 'ship --> retry', 'end', 'end',
    'retry --> dead', 'dead --> bus', 'web --> bus')
  const { markdown, view } = moved(source, 'shop', ['g', 'dead'], 'x')
  const inside = compiled(markdown).roots[0].views.find(({ path }) => path === view)
  assert.equal(inside.nodes[0].id, 'bus')
  assert.deepEqual(inside.nodes.map(({ id, group }) => [id, group]).sort(), [['bus', null], ['dead', null], ['retry', 'h'], ['ship', 'h']])
})
