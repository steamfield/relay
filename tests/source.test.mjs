/** Acceptance through the same ESM entry consumed in Node and the browser worker. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parse, toView } from 'relay-diagrams/source'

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
      if (source.startsWith('sequenceDiagram')) {
        problem(source, 'E_UNSUPPORTED')
        continue
      }
      const graph = result(source)
      const projected = toView(graph)
      assert.equal(projected.ok, true)
      assert.doesNotMatch(JSON.stringify(projected.value), /"(?:range|actions|labelRange|pathRange)":/)
      const plain = result(source.replace(/^[ \t]*%%@.*$/gm, ''))
      const facts = (v) => [
        v.direction,
        v.nodes.map((n) => [n.id, n.label, n.shape, n.group]),
        v.groups.map((g) => [g.id, g.label, g.nodes]),
        v.edges.map((e) => [e.from, e.to, e.style, e.weight, e.label]),
      ]
      assert.deepEqual(facts(graph), facts(plain), file)
      for (const item of [...graph.nodes, ...graph.groups]) assert.equal(valueAt(source, item.range), item.id)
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
  const cases = JSON.parse(read('evidence/003/keywords.json'))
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
    'a-->b',
    'a -->b',
    'a[team@dev] --> b',
    'a -->|a@b| b',
    'a -->|"Label"| n',
    'subgraph s[App (US)]\na\nend',
    'a\n%%@relay 2',
    'a\n%%@relay 1\n%%@kind a bus',
    story + '%%@state a impossible',
    story + '%%@send a -> b "Hi" purple',
  ])
    problem(body(invalid), 'E_UNSUPPORTED')
  assert.equal(result(body('a["team@dev"] --> b')).nodes[0].label, 'team@dev')
  for (const invalid of ['a -->', 'a[', 'a[<svg>]', 'a[""]', story + '%%@then', 'a\n%%@view x "x"'])
    problem(body(invalid), 'E_SYNTAX')
  for (const invalid of [
    'a --> a',
    'a --> b\na --> b',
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
  for (const [limit, make] of [
    [24, (i) => n(i, (k) => 'n' + k)],
    [40, (i) => n(i, (k) => 'a' + Math.floor(k / 7) + ' --> b' + (k % 7))],
    [6, (i) => n(i, (k) => 'subgraph g' + k + '[Group]\nn' + k + '\nend')],
    [40, (i) => 'a\n%%@relay 1\n' + n(i, (k) => '%%@step s' + k + ' "Step"')],
    [
      6,
      (i) => n(i, (k) => 'a --> b' + k) + '\n%%@relay 1\n%%@step x "Step"\n' + n(i, (k) => '%%@send a -> b' + k),
    ],
    [4, (i) => story + Array(i).fill('%%@send a -> b').join('\n%%@then\n')],
    [80, (i) => 'a[' + '🚀'.repeat(i) + ']'],
    [40, (i) => 'a -->|' + 'x'.repeat(i) + '| b'],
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
  problem(body('a'.repeat(81)), 'E_LIMIT')
  const error = problem(body('style --> style_id'), 'E_UNSUPPORTED')
  assert.match(error.repair, /style_id2/)
})
