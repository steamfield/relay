/** Mermaid 13's parser cases, v12 specs and documentation examples, through Relay. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseGitGraph } from '@mermaid-js/diagram-gitgraph/language'
import { parseMindmap } from '@mermaid-js/diagram-mindmap/language'
import { parsePie } from '@mermaid-js/diagram-pie/language'
import { parseTimeline } from '@mermaid-js/diagram-timeline/language'
import { parseXyChart } from '@mermaid-js/diagram-xychart/language'
import { compile } from '@steamfield/relay'
import { value } from './fixtures.mjs'
import { largest } from './pictures/limits.ts'
import { docsExamples } from './pictures-fixtures.mjs'

const parsers = {
  pie: parsePie, xychart: parseXyChart, mindmap: parseMindmap, timeline: parseTimeline,
  // The Git parser takes the main branch separately from the diagram.
  gitGraph(source) {
    const mainBranchName = /^ +mainBranchName: '([^']+)'/m.exec(source)?.[1]
    return parseGitGraph(source, mainBranchName ? { mainBranchName } : undefined)
  },
}

const unsupported = (prefix, ids) => Object.fromEntries(ids.map((id) => [prefix + id, 'E_UNSUPPORTED']))
// Mermaid accepts these, but Relay reports the listed error. Docs numbers repeat on each page.
const exceptions = {
  // The parser accepts uppercase here, but Relay requires the diagram name in lowercase.
  'xychart-cases/header-uppercase-not-detected': 'E_SYNTAX',
  // One header has a comment in place of the separator after pie.
  'pie-cases/quirk 47': 'E_SYNTAX',
  // Zero, negative zero, and charts without any slices.
  ...unsupported('pie-cases/quirk ', [28, 32, 65, 72]),
  ...unsupported('pie-cases/parser case ', [8, 18, 27, 28, 30]),
  ...unsupported('v12-specs/pie.spec.ts#', [1]),
  ...unsupported('v12-specs/pie.test.ts#', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21]),
  // A directive without its closing delimiter can hide the rest of the chart.
  ...unsupported('pie-cases/unclosed directive ', [0, 1]),
  ...unsupported('xychart-cases/unclosed-directive-', [
    'in-data', 'own-line', 'word-argument', 'colon-word', 'line-separator', 'twice',
  ]),
  // Mermaid accepts even when there are no topics, periods or commits.
  ...unsupported('mindmap-cases/', ['empty-body-line-break', 'edge case 48']),
  'timeline-cases/title-bare-takes-next-line': 'E_UNSUPPORTED',
  'timeline-cases/empty': 'E_UNSUPPORTED',
  ...unsupported('timeline-cases/edge case ', [23, 40, 45, 47, 48]),
  ...unsupported('v12-specs/timeline.spec.js#', [1, 2, 3]),
  ...unsupported('v12-specs/gitGraph.spec.ts#', [4, 5]),
  ...unsupported('v12-specs/gitGraph.test.ts#', [11, 12, 13]),
  // England’s history has events longer than 80 characters in both versions.
  'v12-docs/timeline.md#4': 'E_LIMIT',
  'timeline/docs example 4': 'E_LIMIT',
}

// Both refuse these graphs. Relay distinguishes an unknown branch, commit or parent from bad syntax.
const references = new Set([
  'gitGraph-cases/checkout-unknown-branch',
  'gitGraph-cases/merge-unknown-branch',
  'gitGraph-cases/cherry-pick-without-id',
  'gitGraph-cases/cherry-pick-unknown-id',
  'gitGraph-cases/cherry-pick-merge-wrong-parent',
  'gitGraph-cases/cherry-pick-parent-of-ordinary-commit',
  'gitGraph-cases/several-errors',
  ...[55, 58, 60].map((n) => 'v12-specs/gitGraph.spec.ts#' + n),
  ...[19, 20, 22].map((n) => 'v12-specs/gitGraph.test.ts#' + n),
])

// Both refuse a mindmap that is only its header. Relay reports it like the other types without anything in them.
const empty = new Set(['mindmap-cases/reject-header-only', 'mindmap-cases/edge case 46'])

function expectedCode(id, valid) {
  if (valid) return exceptions[id]
  if (empty.has(id)) return 'E_UNSUPPORTED'
  return references.has(id) ? 'E_REFERENCE' : 'E_SYNTAX'
}

const palette = /^@(?:paper|ink|heading|muted|stroke|face|tint|plate|onPlate|plateStroke)$/
const numbered = /^@(?:(?:on-)?(?:fill(?:[1-9]|1[012]))|ground(?:[1-9]|1[012]))$/
const authored = /^@(?:on-|text-|ground-)?own(\d+)$/

function checkColors({ picture }, own) {
  const colors = [...picture.svg.matchAll(/\s(?:fill|stroke)="([^"]*)"/g)]
  assert.ok(colors.length > 0)
  for (const [, color] of colors) {
    if (color === 'none') continue
    const index = authored.exec(color)?.[1]
    assert.ok(palette.test(color) || numbered.test(color) || Number(index) < own.length, color)
  }
}

function casesOf(kind) {
  const files = ['cases', 'v12-specs']
  if (kind === 'xychart') files.push('recovery')
  return files.flatMap((file) =>
    JSON.parse(readFileSync(new URL(`./mermaid/${kind}-${file}.json`, import.meta.url), 'utf8')))
}

test('Mermaid accepts 119 pie cases, 118 with a separator after the header', () => {
  const accepted = casesOf('pie').filter(({ source }) =>
    !parsePie(source).diagnostics.some(({ severity }) => severity === 'error'))
  assert.equal(accepted.length, 119)
  assert.equal(accepted.filter(({ source }) => /^\s*pie(?=[\s;:]|$)/m.test(source)).length, 118)
})

for (const [kind, count, validCases, relayed, docs, shown] of [
  ['pie', 174, 119, 89, 2, 2],
  ['xychart', 237, 103, 96, 8, 8],
  ['mindmap', 128, 85, 83, 15, 15],
  ['timeline', 127, 99, 88, 14, 13],
  ['gitGraph', 159, 107, 102, 35, 35],
]) {
  const corpus = casesOf(kind)
  const examples = docsExamples(kind).map(({ id, source }) => ({ id: kind + '/' + id, source }))
  assert.equal(corpus.length, count)
  assert.equal(examples.length, docs)

  for (const [label, cases, expected, views] of [
    ['cases', corpus, validCases, relayed], ['docs', examples, docs, shown],
  ]) {
    test(`${kind} ${label} draw with Relay colors in both layouts or give their listed code`, async (t) => {
      let accepted = 0
      let prepared = 0
      for (const { id, source } of cases) {
        await t.test(id, async () => {
          const { diagnostics } = parsers[kind](source)
          const valid = !diagnostics.some(({ severity }) => severity === 'error')
          if (valid) accepted++
          const code = expectedCode(id, valid)
          const compiled = await compile(source)
          if (code) {
            assert.equal(compiled.ok, false)
            assert.deepEqual(compiled.diagnostics.map((item) => item.code), [code])
            return
          }
          const { layouts, picture } = value(compiled)
          assert.equal(picture.kind, kind)
          checkColors(layouts.wide, picture.own)
          checkColors(layouts.compact, picture.own)
          prepared++
        })
      }
      assert.equal(accepted, expected)
      assert.equal(prepared, views)
    })
  }
}

for (const [kind, source] of Object.entries(largest)) {
  test(`the largest ${kind} fits the drawing limits in both layouts`, async () => {
    const { layouts, picture: { data } } = value(await compile(source))
    assert.equal(data.kind, kind)
    if (kind === 'pie') assert.equal(data.slices.length, 24)
    if (kind === 'xychart') {
      assert.equal(data.x.names.length, 60)
      assert.deepEqual(data.series.map(({ points }) => points.length), [60, 60, 60, 60, 60, 60, 60, 60])
    }
    if (kind === 'mindmap') assert.equal(data.topics.length, 60)
    if (kind === 'timeline') {
      const periods = data.sections.flatMap((section) => section.periods)
      assert.equal(data.sections.length, 20)
      assert.equal(periods.length, 40)
      assert.equal(periods.flatMap((period) => period.events).length, 120)
    }
    if (kind === 'gitGraph') assert.deepEqual([data.commits.length, data.branches.length], [100, 12])
    for (const { picture } of [layouts.wide, layouts.compact]) {
      const { svg, width, height } = picture
      const bytes = Buffer.byteLength(svg)
      assert.ok(bytes <= 256 * 1024, `${bytes} bytes`)
      const box = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').slice(2).map(Number)
      for (const size of [width, height, ...box]) assert.ok(size > 0 && size <= 65_536, `${size}px`)
    }
  })
}

test('a Git graph with 100 commits and ten tags apiece exceeds the drawing budget', async () => {
  const tags = Array.from({ length: 10 }, (_, i) => ` tag:"v${i}"`).join('')
  const source = largest.gitGraph.replaceAll(/ tag:"[^"]+"/g, tags)
  assert.ok(Buffer.byteLength(source) <= 32 * 1024)
  const compiled = await compile(source)
  assert.equal(compiled.ok, false)
  assert.deepEqual(compiled.diagnostics.map(({ code, message, repair }) => [code, message, repair]), [
    ['E_LIMIT', 'This drawing is too large.', 'Split the diagram.'],
  ])
})
