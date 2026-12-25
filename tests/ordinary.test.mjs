import test from 'node:test'
import assert from 'node:assert/strict'
import { checkMarkdown, renamePart } from '@steamfield/relay/author'
import { diagramsOf } from '@steamfield/relay/link'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { validateDocument } from '@steamfield/relay/validate'
import { value } from './fixtures.mjs'

const fence = (source) => '~~~mermaid\n' + source + '\n~~~\n'
const good = fence('flowchart LR\na[Shop] --> b[Bank]')
const marked = fence('flowchart LR\na[Shop] --> b[Bank]\n%%@relay 1')
const document = (...parts) => parts.join('\nText.\n\n')
const warn = async (markdown, options) => value(await prepareDocument(markdown, { plain: 'warn', ...options }))
const problems = ({ diagnostics }) => diagnostics.map(({ code, severity, block }) => [code, severity, block])

const broken = [
  ['a syntax error', 'flowchart LR\na[Shop --> b', 'E_SYNTAX'],
  ['a form Relay can’t draw', 'flowchart LR\na["<img src=x>"] --> b', 'E_UNSUPPORTED'],
  ['too much for one drawing', 'flowchart LR\n' + Array.from({ length: 101 }, (_, i) => 'a --> b' + (i % 50)).join('\n'), 'E_LIMIT'],
]
for (const [name, source, code] of broken) {
  test(name + ' in an ordinary fence is a warning, and its neighbor is drawn', async () => {
    const publication = await warn(document(fence(source), good))
    assert.deepEqual(problems(publication), [[code, 'warning', 1]])
    assert.equal(publication.report.status, 'valid')
    assert.equal(publication.roots.length, 1)
  })

  test(name + ' in a fence with a marker is still an error', async () => {
    const publication = await warn(document(fence(source + '\n%%@relay 1'), good))
    assert.deepEqual(problems(publication), [[code, 'error', 1]])
    assert.equal(publication.report.status, 'invalid')
  })
}

test('a drawing that can’t be laid out is a warning in an ordinary fence only', async () => {
  // Labels with no room between them.
  const crowd = Array.from({ length: 9 }, (_, i) =>
    Array.from({ length: i }, (_, j) => `p${j} -->|${'W'.repeat(40)}| p${i}`),
  ).flat()
  const source = ['flowchart LR', ...crowd].join('\n')
  const ordinary = await warn(document(fence(source), good), { width: 700 })
  assert.deepEqual(problems(ordinary), [['E_LAYOUT', 'warning', 1]])
  assert.equal(ordinary.report.valid, true)
  assert.equal(ordinary.roots.length, 1)
  const withMarker = await warn(document(fence(source + '\n%%@relay 1'), good), { width: 700 })
  assert.deepEqual(problems(withMarker), [['E_LAYOUT', 'error', 1]])
  assert.equal(withMarker.report.valid, false)
})

test('a Relay command without a marker is an error, because its author meant Relay', async () => {
  for (const source of [
    'flowchart LR\na --> b\n%%@step one "One"',
    'flowchart LR\na@{ label: "A" } --> b\nsubgraph g\nc\nend\n%%@send a -> b',
  ]) {
    const [[code, severity]] = problems(await warn(fence(source)))
    assert.deepEqual([code, severity], ['E_SYNTAX', 'error'])
  }
})

test('a type Relay doesn’t draw is left to the host without a word', async () => {
  const publication = await warn(document(fence('journey\ntitle Day\nsection Go\nWork: 5: Me'), good))
  assert.deepEqual(problems(publication), [])
  assert.equal(publication.roots.length, 1)
})

test('a document without a diagram asks for one, and asks for no marker', async () => {
  const publication = await warn('# Notes\n')
  assert.equal(publication.report.status, 'none')
  assert.equal(publication.report.message, 'No diagrams found. Add a mermaid fence with a diagram Relay draws.')
})

test('an unclosed ordinary fence is a warning at its first line', async () => {
  const { diagnostics } = await warn(document(good, '~~~mermaid\nflowchart LR\na --> b\n'))
  assert.deepEqual(diagnostics.map(({ code, severity, line, range }) => [code, severity, line ?? range?.line]), [
    ['E_SYNTAX', 'warning', 8],
  ])
})

test('ordinary fences never use up the limit for fences with a marker', async () => {
  const many = document(...Array(51).fill(good), marked)
  const { diagnostics, blocks, roots } = value(compileDocument(many, { mode: 'warn' }))
  assert.deepEqual(diagnostics.map(({ code, severity }) => [code, severity]), [['W_IGNORED', 'warning']])
  assert.equal(diagnostics[0].range.start, blocks[50].range.start)
  assert.equal(roots.length, 51)
  assert.equal(blocks[51].disposition, 'selected')
  const tooMany = compileDocument(document(...Array(51).fill(marked)), { mode: 'warn' })
  assert.equal(tooMany.diagnostics[0].code, 'E_LIMIT')
})

test('strict refuses a document for its marked fences only', () => {
  const [, source] = broken[0]
  assert.equal(compileDocument(fence(source), { mode: 'warn', strict: true }).ok, true)
  assert.equal(compileDocument(fence(source + '\n%%@relay 1'), { mode: 'warn', strict: true }).ok, false)
})

test('plain and marker mode judge an ordinary fence as they always did', () => {
  const [, source] = broken[0]
  const status = (plain) => value(validateDocument(fence(source), { plain })).status
  assert.equal(status(true), 'invalid')
  assert.equal(status(false), 'none')
  const refused = validateDocument(good, { plain: 'maybe' })
  assert.equal(refused.diagnostics[0].code, 'E_INPUT')
})

test('checkMarkdown lists ordinary diagrams when it is asked to', async () => {
  const markdown = document(good, marked)
  assert.equal(value(await checkMarkdown(markdown)).diagrams.length, 1)
  assert.equal(value(await checkMarkdown(markdown, 1088, { plain: 'warn' })).diagrams.length, 2)
})

test('a link leaves out an ordinary fence that can’t be drawn', () => {
  const [, source] = broken[0]
  const linked = diagramsOf(value(compileDocument(document(good, fence(source), good), { mode: 'warn' })))
  assert.equal(linked.match(/flowchart LR/g).length, 2)
  assert.doesNotMatch(linked, /\[Shop -->/)
})

test('a part in an ordinary fence can be renamed next to a fence with a problem', () => {
  const [, source] = broken[0]
  const compiled = value(compileDocument(document(fence(source), good), { mode: 'warn' }))
  const [{ path }] = compiled.roots[0].views
  const { markdown } = value(renamePart(compiled, { root: 0, view: path, id: 'a' }, 'shop'))
  assert.equal(markdown, document(fence(source), good.replace('a[Shop]', 'shop[Shop]')))
  assert.equal(renamePart(compiled, { root: 0, view: path, id: 'a' }, 'b').ok, false)
})
