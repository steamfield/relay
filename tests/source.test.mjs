/** Acceptance through the same ESM entry consumed in Node and the browser worker. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parse, toView } from '@steamfield/relay/source'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const body = (statement) => 'flowchart LR\n' + statement
const story = 'a --> b\n%%@relay 1\n%%@step x "Go"\n'
const result = (source) => {
  const parsed = parse(source)
  assert.equal(parsed.ok, true, JSON.stringify(parsed.diagnostics))
  return parsed.value
}
const problem = (source, code) => {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, source?.toString().slice(0, 100))
  const [d] = parsed.diagnostics
  assert.equal(d.code, code, d.message)
  assert.ok(d.repair && d.message && d.range && d.severity === 'error')
  return d
}
const valueAt = (source, { start, end }) => source.slice(start, end)

test('each reference fixture preserves graph spelling, directed links, groups and ordered command spans', () => {
  for (const file of [
    'Language.md',
    'Scenarios.md',
    'Examples/shop.md',
    'Examples/platform.md',
    'Examples/relay-walkthrough.md',
  ]) {
    for (const [, source] of read(file).matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)) {
      // tests/sequence-source.test.mjs reads these.
      if (source.startsWith('sequenceDiagram')) continue
      const graph = result(source)
      const projected = toView(graph)
      assert.equal(projected.ok, true)
      // An axis in a chart has a range of its own, which isn't a place in the source.
      const { picture, ...view } = projected.value
      assert.doesNotMatch(JSON.stringify(view), /"(?:range|actions|labelRange|pathRange)":/)
      const plain = result(source.replace(/^[ \t]*%%@.*$/gm, ''))
      const facts = (v) => [
        v.direction,
        v.nodes.map((n) => [n.id, n.label, n.shape, n.group]),
        v.groups.map((g) => [g.id, g.label, g.nodes]),
        v.edges.map((e) => [e.from, e.to, e.style, e.weight, e.label]),
      ]
      assert.deepEqual(facts(graph), facts(plain), file)
      for (const item of [...graph.nodes, ...graph.groups]) {
        // Relay numbers these itself, because the author gives them no name.
        if (item.generated || item.region || item.shape === 'note') continue
        const isDot = item.mark === 'start' || item.mark === 'end'
        assert.equal(valueAt(source, item.range), isDot ? '[*]' : item.id)
      }
      for (const item of [...graph.nodes, ...graph.groups, ...graph.edges])
        if (item.labelRange) assert.equal(valueAt(source, item.labelRange).trim(), item.label)
      assert.deepEqual(
        graph.actions.map((a) => valueAt(source, a.range)),
        source
          .split('\n')
          .map((s) => s.trim())
          .filter((s) => s.startsWith('%%@')),
      )
      for (const a of graph.actions)
        assert.deepEqual(
          a.argumentRanges.map((r) => valueAt(source, r)),
          a.args,
        )
      assert.throws(() => {
        graph.nodes[0].label = 'changed'
      }, TypeError)
    }
  }
})

test('normalized direction, typed components, direct and reverse paths, raw UTF-16 ranges', () => {
  const src =
    'graph TD\r\n\ta["É 🚀 [UI]"] ==>|fetch| b' +
    '(Server)\r\nb -.-> a\r\n%%@relay 1\r\n%%@kind b worker\r\n%%@step x "Talk"\r\n%%@send b -> a\r\n%%@send a -> b'
  const graph = result(src)
  assert.equal(graph.direction, 'TB')
  assert.deepEqual(
    graph.nodes.map((n) => [n.id, n.label, n.shape, n.kind, n.range]),
    [
      ['a', 'É 🚀 [UI]', 'square', 'service', { start: 11, end: 12, line: 2, column: 2, endColumn: 3 }],
      [
        'b',
        'Server',
        'round',
        'worker',
        {
          start: src.indexOf('b('),
          end: src.indexOf('b(') + 1,
          line: 2,
          column: src.indexOf('b(') - 9,
          endColumn: src.indexOf('b(') - 8,
        },
      ],
    ],
  )
  assert.deepEqual(
    graph.edges.map((e) => [e.from, e.to, e.style, e.weight, e.label, e.heavy]),
    [
      ['a', 'b', 'solid', 'thick', 'fetch', false],
      ['b', 'a', 'dotted', 'normal', '', false],
    ],
  )
  assert.deepEqual(
    graph.story.steps[0].timed[0].transfers.map((t) => [t.key, t.reverse]),
    [
      ['b>a', false],
      ['a>b', false],
    ],
  )
  const renamed = result(src.replace('Server', 'New worker'))
  assert.deepEqual(renamed.story, graph.story)
  assert.equal(renamed.nodes[1].label, 'New worker')
  assert.equal(result(body(story + '%%@send b -> a')).story.steps[0].timed[0].transfers[0].reverse, true)
})

test('duplicate declarations report the offending and original ranges even when the labels match', () => {
  const source = 'graph LR\r\n\ta[First] --> b\r\nb --> a\r\n\ta[First]'
  const d = problem(source, 'E_CONFLICT')
  assert.deepEqual(d.range, {
    start: source.length - 8,
    end: source.length - 7,
    line: 4,
    column: 2,
    endColumn: 3,
  })
  assert.deepEqual(d.related, { start: 11, end: 12, line: 2, column: 2, endColumn: 3 })
  assert.equal(valueAt(source, d.related), 'a')
  const missing = body(story + '%%@send a -> missing')
  const invalid = problem(missing, 'E_REFERENCE')
  assert.equal(valueAt(missing, invalid.range), 'missing')
  assert.deepEqual([invalid.range.line, invalid.range.column, invalid.repair], [5, 14, 'Use one of: a, b.'])
  const duplicate = problem(body(story + '%%@owner b a\n%%@owner b a'), 'E_CONFLICT')
  assert.deepEqual([duplicate.range.line, duplicate.related.line], [6, 5])
})

test('only a single connected solid chain or explicit author selection receives heavy ink', () => {
  for (const [source, keys] of [
    ['b --> c\na --> b', ['b>c', 'a>b']],
    ['a --> b -.-> c', []],
    ['a --> b --> a', []],
    ['a --> b\nx --> y --> x', []],
    ['a --> b\na --> c', []],
    ['a --> c\na --> b', []],
    ['a --> bad --> retry --> fail\na --> ok', []],
    ['a --> bad --> retry --> fail\na ==> ok', ['a>ok']],
    ['a ==> b\n%%@relay 1\n%%@step x "Inspect"', []],
  ])
    assert.deepEqual(
      result(body(source))
        .edges.filter((e) => e.heavy)
        .map((e) => e.from + '>' + e.to),
      keys,
    )
})

test('the measured keyword matrix also applies to later references without silently losing edges', () => {
  const cases = JSON.parse(read('tests/fixtures/scenes/keywords.json'))
  for (const { id, relay } of cases) {
    const forms = [
      id + '[Name] --> n',
      'n --> ' + id + '[Name]',
      id + ' --> n',
      'n --> ' + id,
      'subgraph ' + id + '[Name]\n a[Item]\nend',
      'n["' + id + '"] --> a',
    ]
    assert.equal(forms.map((input) => (parse(body(input)).ok ? 'o' : 'x')).join(''), relay, id)
    if (relay[0] === 'x') problem(body(id + '[Name]\nother --> ' + id), 'E_UNSUPPORTED')
  }
  const fixed = result(
    body('style_id["style"] --> x\nx --> style_id\n%%@relay 1\n%%@step style "Style"\n%%@send x -> style_id'),
  )
  assert.deepEqual(
    [fixed.nodes[0].label, fixed.story.steps[0].timed[0].transfers[0].key],
    ['style', 'x>style_id'],
  )
})

test('unknown forms, conflicting writes and invalid inputs produce useful diagnostics', () => {
  for (const value of [undefined, null, [], {}, false, '', '  ', '\ud800']) {
    problem(value, 'E_INPUT')
    assert.equal(toView(value).diagnostics[0].code, 'E_INPUT')
  }
  for (const invalid of [
    'a[<svg>]',
    'a\n%%@relay 2',
    'a\n%%@relay 1\n%%@kind a bus',
    story + '%%@state a impossible',
    story + '%%@send a -> b "Hi" purple',
  ])
    problem(body(invalid), 'E_UNSUPPORTED')
  for (const label of ['team@dev', '"team@dev"', '"`team@dev`"'])
    assert.equal(result(body('a[' + label + '] -->|a@b| b')).nodes[0].label, 'team@dev')
  for (const invalid of ['subgraph s[App (US)]\na\nend', 'a -->', 'a[', 'a[""]', story + '%%@then', 'a\n%%@view x "x"'])
    problem(body(invalid), 'E_SYNTAX')
  for (const invalid of [
    story + '%%@owner b -',
    story + '%%@send a -> b\n%%@send b -> a',
    story + '%%@send a -> b "Busy" blocked\n%%@owner b a',
  ])
    problem(body(invalid), 'E_CONFLICT')
  const child = problem(body('a[\n%%@relay 1\n%%@view shop.orders'), 'E_SYNTAX')
  assert.equal(child.path, 'shop.orders')
  assert.equal(child.pathRange.line, 4)
})

test('the language limits reject the first excess and measure unicode code points and UTF-8 separately', () => {
  const n = (count, line) => Array.from({ length: count }, (_, i) => line(i)).join('\n')
  const pause = '\n%%@relay 1\n%%@step x "Step"'
  for (const [limit, make] of [
    [24, (i) => n(i, (k) => 'n' + k) + pause],
    [40, (i) => n(i, (k) => 'a' + Math.floor(k / 7) + ' --> b' + (k % 7)) + pause],
    [6, (i) => n(i, (k) => 'subgraph g' + k + '[Group]\nn' + k + '\nend') + pause],
    [40, (i) => 'a\n%%@relay 1\n' + n(i, (k) => '%%@step s' + k + ' "Step"')],
    [
      6,
      (i) => n(i, (k) => 'a --> b' + k) + '\n%%@relay 1\n%%@step x "Step"\n' + n(i, (k) => '%%@send a -> b' + k),
    ],
    [4, (i) => story + Array(i).fill('%%@send a -> b').join('\n%%@then\n')],
    [300, (i) => 'a[' + '🚀'.repeat(i) + ']'],
    [80, (i) => 'a -->|' + 'x'.repeat(i) + '| b'],
    [300, (i) => 'a\n%%@relay 1\n%%@summary "' + 'x'.repeat(i) + '"'],
    [140, (i) => 'a\n%%@relay 1\n%%@step x "' + 'x'.repeat(i) + '"'],
  ]) {
    result(body(make(limit)))
    problem(body(make(limit + 1)), 'E_LIMIT')
  }
  const exact = body('a\n%%🚀').padEnd(32766)
  assert.equal(Buffer.byteLength(exact), 32768)
  result(exact)
  problem(exact + ' ', 'E_LIMIT')
})

test('a bare ID used as a visible label respects the title limit and renames suggest free IDs', () => {
  problem(body('a'.repeat(301)), 'E_LIMIT')
  const error = problem(body('style --> style_id'), 'E_UNSUPPORTED')
  assert.match(error.repair, /style_id2/)
})

/** The code and the text of the first problem, for one graph line or several. */
const refusal = (statement) => {
  const source = body(statement)
  const { code, range } = parse(source).diagnostics?.[0] ?? {}
  return [code, range && valueAt(source, range)]
}

for (const [what, statement, at] of [
  ['a word Mermaid passes over', 'a\nclick\n', 'click'],
  ['a directive that is never closed', 'a\n%%{init: {}\nb', '%%{'],
  ['a link in a Markdown label', 'a["`[Pay](https://example.com)`"]', '[Pay](https://example.com)'],
  ['a blank label', 'a[" "]', ' '],
  ['a link’s ID used as a part', 'a e1@--> b\ne1 --> c', 'e1'],
  ['a diagram inside a part', 'a\nmermaid x {\nflowchart LR\nb\n}', 'mermaid x {'],
])
  test(what + ' waits for a later version instead of being misread', () => {
    assert.deepEqual(refusal(statement), ['E_UNSUPPORTED', at])
  })

test('a header takes a semicolon, and one for another layout is refused', () => {
  assert.equal(result('graph TD;a-->b').direction, 'TB')
  for (const header of ['swimlane-beta LR', 'flowchart-elk LR'])
    assert.equal(valueAt(header + '\na', problem(header + '\na', 'E_UNSUPPORTED').range), header)
  problem('flowchart LR', 'E_SYNTAX')
  problem('%% only a comment', 'E_SYNTAX')
})

test('blank comments and blanks at the end of a line change nothing', () => {
  const graph = result('%%\nflowchart LR  \n  %%\nsubgraph s[Shop] \t\r\na[Pay]  \n%%\nend \n%%\na --> b ')
  assert.deepEqual(
    [graph.nodes.map((n) => [n.id, n.group, n.range.line]), graph.groups.map((g) => [g.label, g.range.line])],
    [
      [
        ['a', 's', 5],
        ['b', null, 9],
      ],
      [['Shop', 4]],
    ],
  )
})

test('a label is the text Mermaid shows, in every outline and in a group title', () => {
  for (const [written, shown] of [
    ['["Pay #1, 50% & more"]', 'Pay #1, 50% & more'],
    ['("#lt;b#gt; #amp;lt;")', '<b> &lt;'],
    ['{"2 * 3 * 4 < 30"}', '2 * 3 * 4 < 30'],
    ['[("#unknown;")]', '#unknown;'],
    ['["`***Pay*** snake_case \\*now\\* #ast;x#ast;`"]', 'Pay snake_case *now* *x*'],
  ])
    assert.equal(result(body('a' + written)).nodes[0].label, shown)
  assert.equal(result(body('subgraph s ["App (US)"]\na\nend')).groups[0].label, 'App (US)')
  for (const label of ['#0;', '#10;', 'x #7;'])
    assert.deepEqual(refusal('a["' + label + '"] --> b'), ['E_SYNTAX', label])
})

test('front matter with an empty title gives none, and a list is refused as one', () => {
  const titled = (title) => '---\ntitle: ' + title + '\n---\nflowchart LR\na'
  const empty = result(titled(''))
  assert.deepEqual([empty.title, empty.warnings], ['', []])
  assert.equal(result(titled('"Shop: orders"')).title, 'Shop: orders')
  const list = titled('[a, b]')
  assert.equal(valueAt(list, problem(list, 'E_UNSUPPORTED').range), '[a, b]')
  const open = '---\ntitle: Shop\nflowchart LR\na'
  assert.equal(valueAt(open, problem(open, 'E_SYNTAX').range), '---')
  problem('flowchart LR\na\n---\ntitle: Shop\n---', 'E_SYNTAX')
})

test('a command shows how to quote the name it was given', () => {
  const graph = 'a.b --> pay/v2\n%%@relay 1\n'
  for (const [command, spelled] of [
    ['%%@kind pay/v2 gateway', /: "pay\/v2"\.$/],
    ['%%@kind a.b gateway', /: "a\.b"\.$/],
    ['%%@view shop.pay/v2', /: shop\."pay\/v2"\.$/],
  ])
    assert.match(problem(body(graph + command), 'E_SYNTAX').repair, spelled)
  assert.deepEqual(refusal(graph + '%%@view shop."pay'), ['E_SYNTAX', 'shop."pay'])
  assert.equal(result(body(graph + '%%@view shop."a.b"')).path, 'shop.a%2Eb')
})

test('a hyphen releases a hold, and a part called - is never taken for one', () => {
  const graph = 'a --> -\n%%@relay 1\n%%@step x "Go"\n%%@owner a '
  assert.deepEqual(refusal(graph + '"-"'), ['E_UNSUPPORTED', '"-"'])
  problem(body(graph + '-'), 'E_CONFLICT')
})

test('via needs the ID of a link, and the repair offers an unused one', () => {
  const graph = 'e1 ==> b\n%%@relay 1\n%%@step x "Go"\n%%@send e1 -> b via'
  assert.deepEqual(refusal(graph), ['E_SYNTAX', '%%@send e1 -> b via'])
  assert.match(problem(body(graph + ' pay'), 'E_REFERENCE').repair, /: e1 e2@==> b\.$/)
})

test('a part with an emoji in its label or a comment before it keeps UTF-16 positions', () => {
  const source = body('a["🚀"]; b["`**é**`"]\n%% 🚀\nc["🚀🚀"]-->d;subgraph x;end')
  const { range } = problem(source, 'E_UNSUPPORTED')
  assert.deepEqual([valueAt(source, range), range.line, range.column], ['x', 4, 24])
  assert.equal(problem(body('🚀 --> b'), 'E_SYNTAX').range.column, 1)
})

test('several statements on one line keep their own groups and places', () => {
  const graph = result(body('subgraph s[Shop];a;end;b-->a\n%%@relay 1'))
  assert.deepEqual(
    graph.nodes.map(({ id, group, range }) => [id, group, range.column]),
    [
      ['a', 's', 18],
      ['b', null, 24],
    ],
  )
})

test('an error at the end of the text points at the last character of the graph', () => {
  const source = body('a --> b\r\nb -->\r\n\r\n%% note\r\n%%@relay 1\r\n%%@view shop "Shop"\r\n')
  const { range } = problem(source, 'E_SYNTAX')
  assert.deepEqual([valueAt(source, range), range.line, range.column, range.endColumn], ['>', 3, 5, 6])
})

test('a nested group keeps its ID range on Windows lines', () => {
  const source = 'flowchart LR\r\nsubgraph one[One]\r\nsubgraph two[Two]\r\na\r\nend\r\nend'
  const { range } = result(source).groups[1]
  assert.deepEqual(
    [valueAt(source, range), range.line, range.column, range.endColumn],
    ['two', 3, 10, 13],
  )
})

test('a repair says what to write without Mermaid’s own notation', () => {
  for (const [statement, repair] of [
    ['a -->', 'Add a node id.'],
    ['a[Pay', 'Add ] to close it.'],
    ['a[Pay (card)]', 'Put the label in double quotes, as in a["Pay (card)"].'],
    ['a[Pay "card"]', 'Put the quotes around the whole label, or take them out.'],
    ['a["Pay', 'Add a closing quote.'],
    ['a -> b', 'Use a --> b, a -.-> b or a ==> b.'],
    ['a --> b c', 'Add a line break.'],
    ['a\nend', 'Remove end, or add a subgraph above it.'],
    ['subgraph s[Shop]\na', 'Add end after its members.'],
  ])
    assert.equal(problem(body(statement), 'E_SYNTAX').repair, repair)
})

test('a message leaves the repair to the repair', () => {
  assert.equal(problem(body('a[Pay'), 'E_SYNTAX').message, 'Unclosed node label: the `[` has no closing `]`.')
})

test('commands stay after the graph and outside its groups', () => {
  for (const [statement, at] of [
    ['subgraph s[Shop]\na\n%%@relay 1\nend', '%%@relay 1'],
    ['a\n%%@relay 1\nb', 'b'],
  ])
    assert.deepEqual(refusal(statement), ['E_SYNTAX', at])
})

test('every link has an ID made from its two parts', () => {
  assert.deepEqual(
    result(body('a --> b --> a')).edges.map((e) => e.id),
    ['a>b', 'b>a'],
  )
})

test('a broken view inside a part with a dot in its name still says where it belongs', () => {
  assert.equal(problem(body('a[\n%%@relay 1\n%%@view shop."a.b"'), 'E_SYNTAX').path, 'shop.a%2Eb')
})

test('a link back to the same part takes a send, and does not make the part its own row', () => {
  const graph = 'a --> a\n%%@relay 1\n'
  const [transfer] = result(body(graph + '%%@step x "Go"\n%%@send a -> a')).story.steps[0].timed[0].transfers
  assert.deepEqual([transfer.key, transfer.reverse], ['a>a', false])
  assert.deepEqual(refusal(graph + '%%@rows a a'), ['E_REFERENCE', 'a'])
})
