/** Check the scopes Markdown themes see and the diagrams inserted by VS Code. */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import markdown from '@shikijs/langs/markdown'
import oniguruma from 'vscode-oniguruma'
import textmate from 'vscode-textmate'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const extension = new URL('../apps/vscode/', import.meta.url)
const json = async (path) => JSON.parse(await readFile(new URL(path, extension), 'utf8'))
const { contributes } = await json('package.json')
const [grammar] = contributes.grammars
const relay = await json(grammar.path)
await oniguruma.loadWASM(await readFile(new URL(import.meta.resolve('vscode-oniguruma/release/onig.wasm'))))

function loadMarkdown(inject) {
  const registry = new textmate.Registry({
    onigLib: Promise.resolve(oniguruma),
    loadGrammar: async (scope) => [relay, ...markdown].find((g) => g.scopeName === scope) ?? null,
    getInjections: (scope) => (inject && grammar.injectTo.includes(scope) ? [grammar.scopeName] : []),
  })
  return registry.loadGrammar('text.html.markdown')
}

const injected = await loadMarkdown(true)
function tokens(lines, language = injected) {
  let stack = textmate.INITIAL
  return lines.map((line) => {
    const row = language.tokenizeLine(line, stack)
    stack = row.ruleStack
    return row.tokens.map(({ startIndex, endIndex, scopes }) => ({
      text: line.slice(startIndex, endIndex),
      scopes,
    }))
  })
}

function scoped(row, text, prefix) {
  const token = row.find((t) => t.text === text)
  assert.ok(
    token?.scopes.some((s) => s.startsWith(prefix + '.')),
    `${text} needs ${prefix} in ${JSON.stringify(row)}`,
  )
}

const step = '%%@step bake "Bake the bread" for 4000ms'

test('Mermaid commands and comments have distinct scopes in indented and list fences', async () => {
  const plain = await loadMarkdown(false)
  for (const [open, indent, close] of [
    ['```', '', '```'],
    ['  ~~~', '  ', '~~~'],
    ['- ```', '  ', '```'],
    ['1. ~~~', '   ', '~~~'],
  ]) {
    const lines = [
      open + 'mermaid',
      indent + step,
      indent + '%%@send oven -> shelf',
      indent + '%% Fresh bread',
      indent + close,
    ]
    const [, command, send, comment] = tokens(lines)
    scoped(command, '%%@step', 'keyword.control')
    scoped(command, 'bake', 'entity.name')
    scoped(command, '"Bake the bread"', 'string.quoted.double')
    scoped(command, '4000ms', 'constant.numeric')
    scoped(send, 'oven', 'entity.name')
    scoped(send, '->', 'keyword.operator')
    scoped(comment, '%% Fresh bread', 'comment.line')
    assert.ok(!command.some((t) => t.scopes.some((s) => s.startsWith('comment.'))))
    assert.ok(
      !tokens(lines, plain)
        .flat()
        .some((t) => t.scopes.some((s) => s.endsWith('.relay'))),
    )
  }
})

test('a shorter fence or a different marker keeps the diagram open', () => {
  const rows = tokens(['````mermaid', '```', '~~~~', step, '````'])
  scoped(rows[3], '%%@step', 'keyword.control')
})

test('closing the fence restores ordinary Markdown and leaves other fences alone', async () => {
  const outside = [
    step,
    '',
    '````text',
    '```mermaid',
    step,
    '```',
    '````',
    '',
    '    ~~~mermaid',
    '    ' + step,
  ]
  const rows = tokens(['~~~ mermaid', step, '~~~~', ...outside])
  scoped(rows[1], '%%@step', 'keyword.control')
  assert.deepEqual(rows.slice(3), tokens(outside, await loadMarkdown(false)))
})

test('Mermaid headers, declarations, links and labels expose theme scopes', () => {
  const lines = [
    'flowchart LR',
    'subgraph bakery',
    'end',
    'classDef hot fill:red',
    'style oven fill:red',
    'sequenceDiagram',
    'participant baker',
    'stateDiagram-v2',
    'state Ready',
    'erDiagram',
    'classDiagram',
    'namespace Shop',
    'gantt',
    'section Baking',
    'pie',
    'xychart-beta',
    'x-axis [Mon]',
    'mindmap',
    'timeline',
    'gitGraph',
    'commit',
  ]
  const rows = tokens([
    '~~~mermaid',
    ...lines,
    'oven[Bread] load@-->|loaves|shelf',
    'baker->>shop: Ready',
    '~~~',
  ])
  lines.forEach((line, i) => scoped(rows[i + 1], line.split(' ')[0], 'keyword.control'))
  const link = rows.at(-3)
  for (const id of ['oven', 'load', 'shelf']) scoped(link, id, 'entity.name')
  scoped(link, '[', 'punctuation')
  scoped(link, '-->', 'keyword.operator')
  scoped(link, '|loaves|', 'string')
  scoped(rows.at(-2), '->>', 'keyword.operator')
})

test('labels, prose and table ends get no scope that misleads', () => {
  const rows = tokens([
    '~~~mermaid', 'A[50%% off] --> B[Next]', 'A ||--|{ B : has', 'customer->>baker: Do you have rye bread',
    'title Checkout rebuild', 'Retry failed charges :done, a1, 2027-01-01, 2d', '2027 : The shop opens',
    'checkout[Checkout] --> end', '~~~',
  ])
  const scopesOf = (row, prefix) =>
    row.filter(({ scopes }) => scopes.some((scope) => scope.startsWith(prefix))).map(({ text }) => text)
  assert.deepEqual(rows.flatMap((row) => scopesOf(row, 'comment.')), [])
  assert.deepEqual(rows.flatMap((row) => scopesOf(row, 'string.')), [])
  assert.deepEqual(rows.map((row) => scopesOf(row, 'entity.')),
    [[], ['A', 'B'], ['A', 'B'], ['customer', 'baker'], [], [], [], ['checkout', 'end'], []])
  assert.deepEqual(scopesOf(rows[2], 'keyword.operator'), ['||--|{'])
})

test('snippet defaults each open one diagram without findings', async () => {
  const snippets = await json(contributes.snippets.find((s) => s.language === 'markdown').path)
  assert.deepEqual(Object.fromEntries(Object.entries(snippets).map(([name, s]) => [name, s.prefix])), {
    'Relay flowchart with steps': 'relay-flow',
    'Relay sequence': 'relay-sequence',
    'Relay diagram inside a part': 'relay-inside',
  })
  for (const { prefix, body } of Object.values(snippets)) {
    const source = body
      .join('\n')
      .replace(/\$\{\d+:([^}]*)\}/g, '$1')
      .replace(/\$\d+/g, '')
    const { roots, diagnostics } = value(await prepareDocument(source))
    assert.deepEqual(diagnostics, [], prefix)
    assert.equal(roots.length, 1, prefix)
    assert.equal(roots[0].views.length, prefix === 'relay-inside' ? 2 : 1, prefix)
  }
})
