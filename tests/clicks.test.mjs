/** A click is an address on a part. The source never supplies executable behavior. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileDocument } from '@steamfield/relay/markdown'
import { parse } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'

const graph = (statement) => 'flowchart LR\na[Shop] --> b[Pay]\n' + statement
const at = (source, { start, end, line, column }) => [source.slice(start, end), line, column]

function refusal(source, code) {
  const result = parse(source)
  assert.equal(result.ok, false)
  assert.equal(result.diagnostics.length, 1)
  const [error] = result.diagnostics
  assert.deepEqual([error.code, error.severity], [code, 'error'])
  assert.ok(error.message && error.repair)
  return at(source, error.range)
}

for (const [what, written, href] of [
  ['an HTTPS address', '"https://docs.example.org/pay#faq"', 'https://docs.example.org/pay#faq'],
  ['an explicit href with a tooltip and target', 'href "http://example.org" "Help" _blank',
    'http://example.org'],
  ['a mail address', '"mailto:help@example.org"', 'mailto:help@example.org'],
  ['a path relative to the current page', '"../guide/pay"', '../guide/pay'],
  ['an entity in a root-relative path', '"/guide#35;pay"', '/guide#pay'],
  ['an escaped query string', '"?p=1&amp;q=2"', '?p=1&q=2'],
  ['a fragment', '"#pay"', '#pay'],
  ['a colon inside a path', '"./notes/javascript:examples"', './notes/javascript:examples'],
]) {
  test('a click keeps ' + what + ' on just the named part', () => {
    const { nodes, warnings } = value(parse(graph('click b ' + written)))
    assert.deepEqual(nodes.map(({ id, href }) => [id, href]), [['a', undefined], ['b', href]])
    assert.deepEqual(warnings, [])
  })
}

test('a click with a list of targets gives each part the same address', () => {
  const { nodes } = value(parse(graph('click a,b "/help"')))
  assert.deepEqual(nodes.map(({ href }) => href), ['/help', '/help'])
})

test('a click inside a group belongs to the member it names', () => {
  const source = 'flowchart LR\nsubgraph team[Team]\na --> b\nclick a "/guide"\nend\nb --> c'
  const { nodes } = value(parse(source))
  assert.deepEqual(nodes.map(({ id, href }) => [id, href]),
    [['a', '/guide'], ['b', undefined], ['c', undefined]])
})

test('Mermaid’s automatic clickable class supplies neither a swatch nor a note', () => {
  const { styles, notes } = value(parse(graph('click a "/help"')))
  assert.equal(styles, undefined)
  assert.deepEqual(notes, [])
})

test('an author’s class survives a click on the same part', () => {
  const source = 'flowchart LR\na[Shop]:::broken --> b\nclick a "/help"\n' +
    '%%@relay 1\n%%@legend broken "Unavailable"'
  const { styles, notes, nodes } = value(parse(source))
  assert.equal(nodes[0].href, '/help')
  assert.equal(styles.parts.get('a').swatch.name, 'broken')
  assert.deepEqual(notes, [])
})

test('a legend cannot name the class Mermaid invents for a click', () => {
  const source = graph('click a "/help"\n%%@relay 1\n%%@legend clickable "Help"')
  assert.deepEqual(refusal(source, 'E_REFERENCE'), ['clickable', 5, 11])
})

test('a click on an unknown part points at its ID', () => {
  const source = graph('click zz "/zz"')
  assert.deepEqual(refusal(source, 'E_REFERENCE'), ['zz', 3, 7])
})

test('callbacks give one warning with both lines and never become links', () => {
  const source = graph('click a runTask "Go"\n%% separate the two forms\nclick b call show() "Help"')
  const { nodes, warnings } = value(parse(source))
  assert.deepEqual(nodes.map(({ href }) => href), [undefined, undefined])
  assert.equal(warnings.length, 1)
  const [{ code, severity, message, range }] = warnings
  assert.deepEqual([code, severity, range.line], ['W_IGNORED', 'warning', 3])
  assert.match(message, /callback/i)
  assert.match(message, /\b3\b.*\b5\b/)
})

test('a call without a tooltip is still a callback', () => {
  const { warnings, nodes } = value(parse(graph('click b call show()')))
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]), [['W_IGNORED', 3]])
  assert.equal(nodes[1].href, undefined)
})

test('a callback and an ignored style each get their own warning in the same diagram', () => {
  const source = graph('click b show\nstyle a stroke-width:4px\nclick a show\nstyle b stroke-width:2px')
  const { warnings } = value(parse(source))
  assert.deepEqual(warnings.map(({ code, range }) => [code, range.line]).sort(),
    [['W_IGNORED', 3], ['W_IGNORED', 4]])
  assert.match(warnings.find(({ range }) => range.line === 3).message, /\b3\b.*\b5\b/)
  assert.match(warnings.find(({ range }) => range.line === 4).message, /\b4\b.*\b6\b/)
})

for (const [what, address] of [
  ['a script', 'javascript:alert(1)'],
  ['mixed case', 'JaVaScRiPt:alert(1)'],
  ['a literal tab in the scheme', 'java\tscript:alert(1)'],
  ['a Mermaid character code', 'java#115;cript:alert(1)'],
  ['an HTML character reference', 'java&#115;cript:alert(1)'],
  ['a named entity for the colon', 'javascript&colon;alert(1)'],
  ['an embedded document', 'data:text/html,hello'],
  ['another transfer protocol', 'ftp://files.example.org/a'],
  ['a network path', '//evil.example'],
  ['an encoded second slash', '/#47;evil.example'],
  ['a backslash in a network path', '/\\evil.example'],
  ['an HTTPS address with no host', 'https://'],
]) {
  test('a click refuses ' + what + ' at the original address', () => {
    const source = graph('click a "' + address + '"')
    assert.deepEqual(refusal(source, 'E_UNSUPPORTED'), [address, 3, 10])
  })
}

test('a bad href inside a quoted list points at the address, excluding the tooltip and target', () => {
  const source = [
    '- > ~~~mermaid',
    '  > flowchart LR',
    '  >   a --> b',
    '  >   click b href "java#115;cript:go" "Details" _blank',
    '  >   %%@relay 1',
    '  > ~~~',
  ].join('\r\n')
  const { roots, diagnostics } = value(compileDocument(source))
  assert.deepEqual(roots, [])
  assert.deepEqual(diagnostics.map(({ code, severity, range }) => [code, severity, ...at(source, range)]),
    [['E_UNSUPPORTED', 'error', 'java#115;cript:go', 4, 21]])
})

test('an unmarked fence with an unsafe address stays source with a warning', () => {
  const source = '~~~mermaid\n' + graph('click b "javascript:go"') + '\n~~~'
  const { roots, diagnostics } = value(compileDocument(source, { strict: true }))
  assert.deepEqual(roots, [])
  assert.deepEqual(diagnostics.map(({ code, severity, range }) => [code, severity, ...at(source, range)]),
    [['E_UNSUPPORTED', 'warning', 'javascript:go', 4, 10]])
})

test('the warning for a callback points at its name, past the word call', () => {
  for (const [statement, name, column] of [
    ['click a call a()', 'a', 14],
    ['click a call call()', 'call', 14],
    ['click a,b call all(1) "Go"', 'all', 16],
    ['click a callback', 'callback', 9],
  ]) {
    const source = graph(statement)
    const [{ range }] = value(parse(source)).warnings
    assert.deepEqual(at(source, range), [name, 3, column], statement)
  }
})
