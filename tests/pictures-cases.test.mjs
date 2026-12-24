/** Mermaid 13's parser cases, v12 specs and documentation examples, through both renderers. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pie } from '@mermaid-js/diagram-pie'
import { parsePie } from '@mermaid-js/diagram-pie/language'
import { createMermaid } from '@mermaid-js/mermaid-base'
import { compile } from 'relay-diagrams'
import { value } from './fixtures.mjs'
import cases from './mermaid/pie-cases.json' with { type: 'json' }
import specs from './mermaid/pie-v12-specs.json' with { type: 'json' }
import { docsExamples } from './pictures-fixtures.mjs'

const mermaid = createMermaid()
await mermaid.registerPlugins([pie])
const corpus = [...cases, ...specs]
const examples = docsExamples('pie')
assert.equal(corpus.length, 174)
assert.equal(examples.length, 2)

const unsupported = (prefix, ids) => Object.fromEntries(ids.map((id) => [prefix + id, 'E_UNSUPPORTED']))
const exceptions = {
  // One header has a comment in place of the separator after pie.
  'pie-cases/quirk 47': 'E_SYNTAX',
  // Zero, negative zero, and charts without any slices.
  ...unsupported('pie-cases/quirk ', [28, 32, 65, 72]),
  ...unsupported('pie-cases/parser case ', [8, 18, 27, 28, 30]),
  ...unsupported('v12-specs/pie.spec.ts#', [1]),
  ...unsupported('v12-specs/pie.test.ts#', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21]),
  // A directive without its closing delimiter can hide the rest of the chart.
  ...unsupported('pie-cases/unclosed directive ', [0, 1]),
}

function checkColors({ picture }) {
  const colors = [...picture.svg.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)]
  assert.ok(colors.length > 0)
  for (const [, color] of colors)
    assert.match(color, /^(?:none|transparent|@(?:fill(?:[1-9]|1[012])|ink|heading|stroke))$/)
}

const accepted = []
for (const { id, source } of [...corpus, ...examples]) {
  const { diagnostics } = parsePie(source)
  const refused = diagnostics.some(({ severity }) => severity === 'error')
  if (!refused) accepted.push({ id, source })
  const code = refused ? 'E_SYNTAX' : exceptions[id]
  test(`Mermaid’s ${id} ${code ? 'gives ' + code : 'draws in both layouts with only Relay colors'}`, async () => {
    const drawing = mermaid.render('chart', source)
    if (refused) await assert.rejects(drawing)
    else assert.match((await drawing).svg, /<svg\b/)
    const compiled = await compile(source)
    if (code) {
      assert.equal(compiled.ok, false)
      assert.deepEqual(compiled.diagnostics.map((item) => item.code), [code])
      return
    }
    const { layouts } = value(compiled)
    checkColors(layouts.wide)
    checkColors(layouts.compact)
  })
}

test('Mermaid accepts 119 cases, including one without a separator after pie, and both docs examples', () => {
  const sources = accepted.filter(({ id }) => !id.startsWith('docs example '))
  assert.equal(sources.length, 119)
  assert.equal(sources.filter(({ source }) => /^\s*pie(?=[\s;:]|$)/m.test(source)).length, 118)
  const ids = accepted.map(({ id }) => id)
  assert.deepEqual(ids.filter((id) => id.startsWith('docs example ')), ['docs example 1', 'docs example 2'])
  for (const id of Object.keys(exceptions)) assert.ok(ids.includes(id), id)
})
