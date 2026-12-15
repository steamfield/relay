/** Compiler regressions through the Markdown and playback interfaces. */
import assert from 'node:assert/strict'
import test from 'node:test'
import {sample} from '../../../experiments/004/sample.mjs'
import {compile} from '../compile.mjs'
import {SourceError} from '../contract.mjs'
import {examples} from '../examples.mjs'

const diagram = body => '~~~mermaid\nflowchart LR\n' + body + '\n~~~'
const pair = 'a --> b\n%%@relay 1\n'
const parent = diagram(pair + '%%@view home "Home"')
const child = diagram(pair + '%%@view home.a')

function diagnostic(source, line, column, message, repair) {
  assert.throws(() => compile(source), error => {
    assert.ok(error instanceof SourceError)
    assert.deepEqual(error.diagnostic, {line, column, message, repair})
    return true
  })
}

test('Only real mermaid fences contribute nodes and prose remains inert', () => {
  const source = [
    '<script>alert(1)</script>', '~~~~text', examples.plain, '~~~~',
    '~~~mermaid title', 'graph LR', 'x[Left] -->|Move| y', '~~~'
  ].join('\n')
  const node = (id, label) => ({id, label, kind: 'service', subtitle: '', rows: [],
    outside: false, inside: 0, status: false, details: []})
  assert.deepEqual(compile(source), {root: {
    title: '', summary: '', nodes: [node('x', 'Left'), node('y', 'y')],
    edges: [{from: 'x', to: 'y', label: 'Move', heavy: true}], story: null
  }, child: null})
})

test('Quoted CRLF errors point to the original token, including container indentation', () => {
  const source = ['Intro', '', '> ~~~mermaid', '> flowchart LR', '>   a --> b', '>   %%@relay 1',
    '>   %%@step pay "Pay"', '>   %%@send a -> no', '> ~~~'].join('\r\n')
  diagnostic(source, 8, 18, 'Unknown node no.', 'Use one of: a, b.')
})

test('Boundary identity follows parent links and leaves unrelated IDs local', () => {
  const outer = diagram('left --> a[Dispatch] --> right --> endNode\n%%@relay 1\n%%@view team "Team"')
  const inner = diagram('left --> endNode --> right\n%%@relay 1\n%%@view team.a')
  const {root, child} = compile(outer + '\n\n' + inner)
  assert.deepEqual([root.title, child.title], ['Team', 'Dispatch'])
  assert.deepEqual(root.nodes.map(node => [node.id, node.inside]),
    [['left', 0], ['a', 1], ['right', 0], ['endNode', 0]])
  assert.deepEqual(child.nodes.map(node => [node.id, node.outside]),
    [['left', true], ['endNode', false], ['right', true]])
})

test('Prototype names, row statuses and escaped text survive JSON and direct seeks', () => {
  const source = diagram(String.raw`constructor --> toString
%%@relay 1
%%@summary "Ready \"now\""
%%@rows constructor toString
%%@subtitle toString "Path A\\B"
%%@kind constructor client
%%@kind toString worker
%%@step valueOf "Begin"
%%@state constructor waiting "Needs \"yes\""
%%@step next "Reply" for 1500ms
%%@send toString -> constructor "Say \"yes\"" attention
%%@state constructor done`)
  const {root} = JSON.parse(JSON.stringify(compile(source)))
  assert.equal(root.summary, 'Ready "now"')
  assert.deepEqual(root.nodes, [
    {id: 'constructor', label: 'constructor', kind: 'client', subtitle: '', rows: ['toString'],
      outside: false, inside: 0, status: true, details: ['Needs "yes"']},
    {id: 'toString', label: 'toString', kind: 'worker', subtitle: 'Path A\\B', rows: [],
      outside: false, inside: 0, status: true, details: []}
  ])
  const {story} = root
  assert.deepEqual([story.poster, story.total], [0, 4700])
  const idle = {state: 'idle', detail: ''}
  const waiting = {state: 'waiting', detail: 'Needs "yes"'}
  const transfer = {from: 'toString', to: 'constructor', key: 'constructor>toString', reverse: true,
    label: 'Say "yes"', tone: 'attention', length: 1}
  assert.deepEqual(sample(story, 3900), {t: 3900, step: 'next', caption: 'Reply', settled: true,
    facts: {constructor: {state: 'done', detail: ''}, toString: idle}, outcomes: [transfer], flights: []})
  assert.deepEqual(sample(story, 3375), {t: 3375, step: 'next', caption: 'Reply', settled: false,
    facts: {constructor: waiting, toString: idle}, outcomes: [], flights: [{...transfer, distance: .25, routeOffset: .75}]})
  assert.deepEqual(sample(story, 0), {t: 0, step: 'valueOf', caption: 'Begin', settled: true,
    facts: {constructor: waiting, toString: idle}, outcomes: [], flights: []})
})

test('Shop keeps its first charge in transit until both facts change at arrival', () => {
  const {story} = compile(examples.shop).root
  const idle = {state: 'idle', detail: ''}
  const running = {state: 'running', detail: ''}
  const charge = {from: 'orders', to: 'payments', key: 'orders>payments', reverse: false,
    label: 'Charge', tone: '', length: 1}
  const step = {step: 'charge', caption: 'Orders asks Payments to charge the card'}
  assert.deepEqual(sample(story, 350), {...step, t: 350, settled: false,
    facts: {checkout: idle, orders: idle, payments: idle, bank: idle},
    outcomes: [], flights: [{...charge, distance: .5, routeOffset: .5}]})
  assert.deepEqual(sample(story, 700), {...step, t: 700, settled: true,
    facts: {checkout: idle, orders: running, payments: running, bank: idle},
    outcomes: [charge], flights: []})
})

const fenceRepair = 'Paste a flowchart LR inside a mermaid fence.'
const kindRepair = 'Choose service, client, worker.'
const linkRepair = 'Use a --> b or a -->|label| b.'
const pathRepair = 'Use %%@view home.a or another parent node.'
const adjacent = block => parent + '\n' + block

for (const [name, ...expected] of [
  ['missing input', undefined, 1, 1, 'Expected nonempty Markdown.', fenceRepair],
  ['bare graph', 'flowchart LR\na', 1, 1, 'No mermaid fence found.', fenceRepair],
  ['empty fence', '~~~mermaid\n~~~', 1, 1, 'Empty mermaid fence.', fenceRepair],
  ['indented false closer', '  ~~~mermaid\nflowchart LR\na\n    ~~~\n', 1, 3, 'Unclosed mermaid fence.', 'Close the fence with ~~~.'],
  ['null byte', diagram('a[s\0]'), 3, 4, 'Unexpected null character.', 'Remove the control character.'],
  ['markup', diagram('a[<img>]'), 3, 3, 'Expected nonempty plain text.', 'Remove markup and control characters.'],
  ['direction', diagram('a').replace('LR', 'TB'), 2, 1, 'Only left-to-right diagrams are supported.', 'Use flowchart LR.'],
  ['shape', diagram('a --> b(Disk)'), 3, 7, 'Only rectangular nodes are supported.', 'Use id[Label].'],
  ['group', diagram('subgraph demo[Demo]\na\nend'), 3, 1, 'Groups are unsupported.', 'Move the nodes outside the subgraph and remove its wrapper.'],
  ['cycle', diagram('a --> b --> c\nc --> a'), 4, 3, 'This link creates a cycle.', 'Remove the link or change its direction.'],
  ['dotted', diagram('a -.-> b'), 3, 3, 'Unsupported link style.', linkRepair],
  ['thick', diagram('a ==> b'), 3, 3, 'Unsupported link style.', linkRepair],
  ['unsupported kind', diagram(pair + '%%@kind a host'), 5, 11, 'Unsupported kind value.', kindRepair],
  ['unknown kind', diagram(pair + '%%@kind a typo'), 5, 11, 'Unsupported kind value.', kindRepair],
  ['invalid state', diagram(pair + '%%@step s "Try"\n%%@state a bad'), 6, 12, 'Unsupported state value.', 'Choose idle, running, waiting, done, failed.'],
  ['invalid tone', diagram(pair + '%%@step s "Try"\n%%@send a -> b "Try" bad'), 6, 22, 'Unsupported send value.', 'Choose attention, blocked.'],
  ['ownership', diagram(pair + '%%@step s "Try"\n%%@owner a b'), 6, 1, 'Ownership is unsupported.', 'Remove the %%@owner command.'],
  ['orphan', child, 5, 9, 'A child view needs a parent.', 'Place the parent fence immediately before this one.'],
  ['unrelated', adjacent(child.replace('home.a', 'other.a')), 11, 9, 'The second view must open a node of home.', pathRepair],
  ['grandchild', adjacent(child.replace('home.a', 'home.a.b')), 11, 9, 'The second view must open a node of home.', pathRepair],
  ['child story', adjacent(child.replace('home.a', 'home.a\n%%@step s "Try"')), 12, 1, 'Child views must be static.', 'Remove the child steps and actions.'],
  ['empty interior', adjacent(child.replace('a --> b', 'b')), 11, 9, 'Only outside neighbors appear in this view.', 'Add an internal node with its own ID.'],
  ['changed parent', adjacent(child.replace(/^/gm, '> ')), 7, 1, 'The diagrams are separated.', 'Place the child immediately after its parent with only blank lines between.'],
  ['extra fence', adjacent(child) + '\n' + parent, 13, 1, 'Too many mermaid fences.', 'Keep one root and at most one child.']
]) {
  test('Source repair for ' + name, () => diagnostic(...expected))
}
