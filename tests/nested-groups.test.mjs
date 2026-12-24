/** Groups in groups, and links and sends that end on a group, from the source to the drawing. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromHtml } from 'hast-util-from-html'
import { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { parse, toView } from '@steamfield/relay/source'
// What a step says and shows, without the layout that `compile` needs.
import { account } from '../dist/story/account.js'
import { value } from './fixtures.mjs'
import { scene, source as written } from './nested-fixtures.mjs'

const body = (...lines) => 'flowchart LR\n' + lines.join('\n')
const read = (...lines) => value(parse(body(...lines)))

/** The code of the first problem, and the text it points at. */
function refusal(...lines) {
  const source = body(...lines)
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source)
  const [{ code, range }] = parsed.diagnostics
  return [code, source.slice(range.start, range.end)]
}

/** What each group holds directly, sorted, as Mermaid's own model has it. */
const inMermaid = (source) =>
  Object.fromEntries(parseFlowchart(source).model.subgraphs.map(({ id, nodes }) => [id, nodes.toSorted()]))
const inRelay = ({ groups }) =>
  Object.fromEntries(
    groups.map(({ id, nodes }) => [
      id,
      [...nodes, ...groups.filter(({ parent }) => parent === id).map((group) => group.id)].sort(),
    ]),
  )

test('a diagram with groups in groups is read whole: parts, links, groups and story', () => {
  const { nodes, edges, groups, story } = value(toView(value(parse(written))))
  assert.deepEqual(
    { nodes, edges, groups, story },
    { nodes: scene.nodes, edges: scene.edges, groups: scene.groups, story: scene.story },
  )
})

// Mermaid lists the innermost group first and its members backwards.
for (const [what, lines, tree] of [
  [
    'groups beside and inside each other, in source order',
    `subgraph outer[Outer]
a
subgraph one[One]
b --> c
end
d
subgraph two[Two]
e
end
end`,
    [
      ['outer', ['a', 'd'], undefined],
      ['one', ['b', 'c'], 'outer'],
      ['two', ['e'], 'outer'],
    ],
  ],
  [
    'four levels, where three hold only a group',
    'subgraph l1\nsubgraph l2\nsubgraph l3\nsubgraph l4\na\nend\nend\nend\nend',
    [
      ['l1', [], undefined],
      ['l2', [], 'l1'],
      ['l3', [], 'l2'],
      ['l4', ['a'], 'l3'],
    ],
  ],
  [
    'a part that the outer group links to after the inner one lists it',
    'subgraph g[G]\nsubgraph h[H]\na\nend\na --> b\nend',
    [
      ['g', ['b'], undefined],
      ['h', ['a'], 'g'],
    ],
  ],
  [
    'a part that the outer group links to before the inner one lists it',
    'subgraph g[G]\na --> b\nsubgraph h[H]\nb\nend\nend',
    [
      ['g', ['a'], undefined],
      ['h', ['b'], 'g'],
    ],
  ],
  [
    'a group that another one names in a link, which puts it inside',
    'subgraph one[One]\na --> two\nend\nsubgraph two[Two]\nb\nend',
    [
      ['one', ['a'], undefined],
      ['two', ['b'], 'one'],
    ],
  ],
])
  test('Relay reads the group tree as Mermaid does: ' + what, () => {
    const parsed = read(lines)
    assert.deepEqual(
      parsed.groups.map(({ id, nodes, parent }) => [id, nodes, parent]),
      tree,
    )
    assert.deepEqual(inRelay(parsed), inMermaid(body(lines)))
    // A part says which group it is in, too.
    for (const { id, group } of parsed.nodes)
      assert.equal(group, tree.find(([, nodes]) => nodes.includes(id))?.[0] ?? null, id)
  })

for (const [what, lines, parents] of [
  ['itself', 'subgraph g[G]\ng --> a\nend', [['g', undefined]]],
  [
    'the group around it',
    'subgraph g[G]\nsubgraph h[H]\ng --> a\nend\nend',
    [
      ['g', undefined],
      ['h', 'g'],
    ],
  ],
])
  test('a group that names ' + what + ' never ends up inside itself', () => {
    const { nodes, edges, groups } = read(lines)
    assert.deepEqual(groups.map(({ id, parent }) => [id, parent]), parents)
    assert.deepEqual(nodes.map(({ id }) => id), ['a'])
    assert.deepEqual(edges.map(({ from, to }) => [from, to]), [['g', 'a']])
  })

test('a part listed in two groups stays in the first, with a warning at the second', () => {
  const lines = 'subgraph g[G]\na --> b\nend\nsubgraph h[H]\nb --> c\nend'
  const parsed = read(lines)
  assert.deepEqual(parsed.groups.map(({ id, nodes }) => [id, nodes]), [
    ['g', ['a', 'b']],
    ['h', ['c']],
  ])
  assert.deepEqual(inRelay(parsed), inMermaid(body(lines)))
  assert.deepEqual(
    parsed.warnings.map(({ severity, range }) => [
      severity,
      body(lines).slice(range.start, range.end),
      range.line,
      range.column,
    ]),
    [['warning', 'b', 6, 1]],
  )
})

for (const [what, lines, at] of [
  ['inside another', 'subgraph g[G]\nsubgraph h[H]\nend\na\nend', 'h'],
  ['four levels deep', 'subgraph g\na\nsubgraph h\nb\nsubgraph i\nc\nsubgraph j[J]\nend\nend\nend\nend', 'j'],
  ['whose only part is already in an earlier group', 'subgraph g[G]\na\nend\nsubgraph h[H]\na\nend', 'h'],
  ['that names only itself', 'subgraph g[G]\ng\nend\na', 'g'],
])
  test('an empty group ' + what + ' is refused at its name', () => {
    assert.deepEqual(refusal(lines), ['E_UNSUPPORTED', at])
  })

test('a fifth level is over the limit, at that group', () => {
  const names = ['one', 'two', 'three', 'four', 'five']
  const headers = names.map((name) => `subgraph ${name}[Level ${name}]`)
  const [code, at] = refusal(...headers, 'a', ...names.map(() => 'end'))
  assert.equal(code, 'E_LIMIT')
  assert.match(at, /^(subgraph )?five(\[Level five\])?$/)
})

for (const [what, lines, directions] of [
  ['followed when its links stay inside', 'subgraph g\ndirection TB\na --> b\nend\nc --> d', { g: 'TB' }],
  ['TB when it is written TD', 'subgraph g\ndirection TD\na\nend', { g: 'TB' }],
  ['the last one when it has two', 'subgraph g\ndirection TB\ndirection RL\na\nend', { g: 'RL' }],
  ['followed when a link ends on the group itself', 'subgraph g\ndirection TB\na\nend\nc --> g', { g: 'TB' }],
  ['followed when a part in it links to the group', 'subgraph g\ndirection TB\na --> b\nb --> g\nend', { g: 'TB' }],
  [
    'ignored when a link crosses its edge',
    'subgraph g\ndirection TB\na --> b\nend\nc --> a',
    { g: undefined },
  ],
  [
    'ignored only in the inner group when a link stays inside the outer one',
    'subgraph g\ndirection TB\nsubgraph h\ndirection RL\na --> b\nend\nc --> a\nend',
    { g: 'TB', h: undefined },
  ],
  [
    'ignored at every level that a link crosses',
    'subgraph g\ndirection TB\nsubgraph h\ndirection RL\na --> b\nend\nend\nc --> a',
    { g: undefined, h: undefined },
  ],
])
  test('a group’s direction is ' + what, () => {
    const { direction, groups } = value(toView(read(lines)))
    assert.equal(direction, 'LR')
    assert.deepEqual(Object.fromEntries(groups.map((group) => [group.id, group.direction])), directions)
    // An unused direction is left out, so nothing new is published.
    for (const group of groups) assert.equal('direction' in group, directions[group.id] !== undefined)
  })

test('a direction Mermaid doesn’t have is refused at the word', () => {
  assert.deepEqual(refusal('subgraph g[G]\ndirection XX\na\nend'), ['E_SYNTAX', 'XX'])
})

const two = 'subgraph g[G]\na\nend\nsubgraph h[H]\nb\nend'

test('links start and end on groups, with IDs made the way they are for parts', () => {
  const { nodes, edges } = read(two, 'c -->|asks| g\ng --> h\ng --> h\nh e1@--> c\na --> g\nc & g --> b')
  // Mermaid lists g and h with the parts, because links name them.
  assert.deepEqual(nodes.map(({ id }) => id), ['a', 'b', 'c'])
  assert.deepEqual(edges.map(({ id, from, to, label }) => [id, from, to, label]), [
    ['c>g', 'c', 'g', 'asks'],
    ['g>h', 'g', 'h', ''],
    ['g>h#2', 'g', 'h', ''],
    ['e1', 'h', 'c', ''],
    ['a>g', 'a', 'g', ''],
    ['c>b', 'c', 'b', ''],
    ['g>b', 'g', 'b', ''],
  ])
})

test('every place that names a group is found: a link, its header and a send', () => {
  const { mentions } = value(parse(written))
  assert.deepEqual(
    mentions
      .filter(({ id }) => id === 'backend')
      .map(({ range }) => [written.slice(range.start, range.end), range.line, range.column]),
    [
      ['backend', 2, 18],
      ['backend', 3, 12],
      ['backend', 12, 17],
    ],
  )
})

const linked = two + '\nc --> g\ng --> h\n%%@relay 1\n'
const step = linked + '%%@step go "Go"\n'

for (const [what, command, source, at] of [
  ['a state', '%%@state g waiting', step, 'g'],
  ['an owner', '%%@owner g c', step, 'g'],
  ['something to own', '%%@owner c g', step, 'g'],
  ['a kind', '%%@kind g queue', linked, 'g'],
  ['rows', '%%@rows g c', linked, 'g'],
  ['a place in a part’s rows', '%%@rows c g', linked, 'g'],
  ['a subtitle', '%%@subtitle g "Words"', linked, 'g'],
])
  test('a group can’t have ' + what + ', because only parts do', () => {
    assert.deepEqual(refusal(source + command), ['E_REFERENCE', at])
    // The choices it offers would work.
    assert.deepEqual(parse(body(source + command)).diagnostics[0].expected, ['a', 'b', 'c'])
  })

test('a send to an unknown name offers the groups too', () => {
  const [{ code, expected }] = parse(body(step + '%%@send c -> nope')).diagnostics
  assert.equal(code, 'E_REFERENCE')
  assert.deepEqual(expected.toSorted(), ['a', 'b', 'c', 'g', 'h'])
})

test('a send to a group needs a link to that group, and one to a part in it isn’t enough', () => {
  const source = 'subgraph g[G]\na\nend\nc --> a\n%%@relay 1\n%%@step go "Go"\n%%@send c -> g'
  assert.deepEqual(refusal(source), ['E_REFERENCE', 'g'])
})

/** What one send does in the fixture's diagram: what is in focus, and what the transcript says. */
function sent(command, source = written) {
  const parsed = value(parse(source.replace('%%@send shop -> backend "Order"', command)))
  const { focus, transcript } = account(value(toView(parsed)))
  assert.deepEqual([focus.length, transcript.length], [1, 1])
  return { nodes: focus[0].nodes, routes: focus[0].routes, events: transcript[0].events }
}

for (const [what, command, expected] of [
  [
    'to a group shows every part in it, at any depth',
    '%%@send shop -> backend "Order"',
    {
      nodes: ['shop', 'api', 'orders', 'cache'],
      routes: ['shop>backend'],
      events: ['Shop → Backend · Order · Delivered'],
    },
  ],
  [
    'to an inner group leaves out what is around it',
    '%%@send api -> data',
    { nodes: ['api', 'orders', 'cache'], routes: ['api>data'], events: ['API → Data · Delivered'] },
  ],
  [
    'back from a group uses the same link',
    '%%@send backend -> shop "No" blocked',
    {
      nodes: ['shop', 'api', 'orders', 'cache'],
      routes: ['shop>backend'],
      events: ['Backend → Shop · No · Blocked'],
    },
  ],
])
  test('a send ' + what, () => assert.deepEqual(sent(command), expected))

test('a send between a group and its own part shows the whole group', () => {
  const source = written.replace('api --> data', 'api --> data\n    backend --> api')
  assert.deepEqual(sent('%%@send backend -> api', source), {
    nodes: ['api', 'orders', 'cache'],
    routes: ['backend>api'],
    events: ['Backend → API · Delivered'],
  })
})

test('the transcript tells a part and a group with the same name apart', () => {
  const [event] = sent('%%@send shop -> backend', written.replace('shop[Shop]', 'shop[Backend]')).events
  const [from, to] = event.replace(' · Delivered', '').split(' → ')
  assert.ok(from.startsWith('Backend') && to.startsWith('Backend'), event)
  assert.notEqual(from, to)
})

const words = (node) => node.value ?? node.children.map(words).join('')
/** Every element that passes, from the outside in. `skip` stops at an element without looking inside. */
const find = (node, wanted, skip = () => false) =>
  (node.children ?? []).flatMap((child) =>
    skip(child) ? [] : [...(wanted(child) ? [child] : []), ...find(child, wanted, skip)],
  )
const isGroup = ({ properties }) => properties?.dataGroup !== undefined
const svg = (view, layout) => fromHtml(value(renderSvg(view, { layout })), { fragment: true, space: 'svg' })
/** The marks a group draws itself, without those of a group inside it. */
function drawn(view, layout, id) {
  const [group] = find(svg(view, layout), (node) => isGroup(node) && node.properties.dataGroup === id)
  return (tag) =>
    find(group, (node) => node.tagName === tag, isGroup).map((node) => ({ ...node.properties, node }))
}

for (const layout of ['wide', 'compact'])
  test('every group has a whole outline and only the outermost a ground: ' + layout, () => {
    const outlines = {
      wide: { backend: [260, 12, 460, 256], data: [476, 52, 220, 192] },
      compact: { backend: [6, 100, 316, 312], data: [14, 228, 300, 176] },
    }[layout]
    for (const [id, grounds] of [['backend', 1], ['data', 0]]) {
      const rects = drawn(scene, layout, id)('rect')
      assert.equal(rects.filter(({ fill }) => fill !== 'none').length, grounds, id)
      assert.deepEqual(
        rects
          .filter(({ stroke }) => stroke && stroke !== 'none')
          .map(({ x, y, width, height }) => [x, y, width, height].map(Number)),
        [outlines[id]],
      )
    }
  })

test('a heading is 14 px, 12 in and 21 down, at every level', () => {
  for (const [id, text, x, y] of [['backend', 'Backend', 272, 33], ['data', 'Data', 488, 73]]) {
    const headings = drawn(scene, 'wide', id)('text')
    assert.deepEqual(
      headings.map(({ node, fontSize, x, y }) => [words(node), ...[fontSize, x, y].map(Number)]),
      [[text, 14, x, y]],
    )
  }
})

test('a ground has the color of most parts inside, at any depth', () => {
  const busy = structuredClone(scene)
  for (const node of busy.nodes) if (node.group === 'data') node.kind = 'worker'
  const ground = (view) => drawn(view, 'wide', 'backend')('rect').find(({ fill }) => fill !== 'none').fill
  assert.deepEqual([ground(scene), ground(busy)], ['#e6e9ff', '#ffe9f3'])
})

test('the text version lists a group inside its group, each part once, and names groups in links', () => {
  const html = value(renderFigure(scene, { instanceId: 'shop' })).replace(/<svg[\s\S]*?<\/svg>/g, '')
  const page = fromHtml(html, { fragment: true })
  const isItem = (node) => node.tagName === 'li'
  const named = (within, name) => find(within, (node) => isItem(node) && words(node).startsWith(name))
  const [backend, ...others] = named(page, 'Backend')
  assert.equal(others.length, 0)
  const [data, ...more] = named(backend, 'Data')
  assert.equal(more.length, 0)
  const said = (node, name) => words(node).split(name).length - 1
  assert.deepEqual(['Orders', 'Cache', 'API', 'Shop'].map((name) => said(data, name)), [1, 1, 0, 0])
  assert.deepEqual(['Orders', 'Cache', 'API', 'Shop'].map((name) => said(backend, name)), [1, 1, 1, 0])
  for (const link of ['Shop → Backend', 'API → Data', 'Orders → Cache'])
    assert.ok(words(page).includes(link), link)
})
