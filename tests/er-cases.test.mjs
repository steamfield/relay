/** Mermaid's ER diagrams at 13.0.0: its parser cases, its v12 specs and the examples in its docs. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseEr } from '@mermaid-js/diagram-er/language'
import { compile } from '@steamfield/relay'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import cases from './mermaid/er-cases.json' with { type: 'json' }
import specs from './mermaid/er-v12-specs.json' with { type: 'json' }

const page = readFileSync(new URL('./mermaid/er-docs.md', import.meta.url), 'utf8')
const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source], index) => ({
  id: 'docs example ' + (index + 1),
  source,
}))

const noTables = ['E_SYNTAX', 'erDiagram']
/** Valid in Mermaid, and never drawn by Relay: the code, and the text it points at. */
const exceptions = {
  // Only colors.
  'er-cases/line separators 10': noTables,
  'er-cases/line separators 11': noTables,
  'er-cases/preprocessing 3': noTables,
  'er-cases/preprocessing 6': noTables,
  'v12-specs/parser/erDiagram.spec.js#615': noTables,
  'v12-specs/parser/erDiagram.spec.js#616': noTables,
  // Mermaid reads only the direction in these, wherever it stands, so there is no table.
  'er-cases/preprocessing 21': noTables,
  'er-cases/preprocessing 22': noTables,
  // A link's text with a tag, which Relay refuses in every type of diagram.
  'er-cases/preprocessing 8': ['E_UNSUPPORTED', '<b class="x">y</b>'],
  // Mermaid keeps the first `;` as part of the color, and it isn't a color Relay can read.
  'er-cases/preprocessing 4': ['E_SYNTAX', '#f00;stroke:#00f'],
  'er-cases/preprocessing 7': ['E_SYNTAX', '#f00; style x:#0;y'],
  // The subgraph has nothing in it.
  'v12-specs/parser/subgraph.spec.js#7': ['E_UNSUPPORTED', 'empty'],
  // A name of more than 80 characters.
  'v12-specs/parser/erDiagram.spec.js#523': [
    'E_LIMIT',
    'a~`!@#$^&*()-=+[]{}|/;:\'.?¡⁄™€£‹¢›∞ﬁ§‡•°ª·º‚≠±œŒ∑„®†ˇ¥Á¨ˆˆØπ∏“«»åÅßÍ∂ÎƒÏ©˙Ó∆Ô˚¬Ò…ÚæÆΩ¸≈π˛çÇ√◊∫ı˜µÂ≤¯≥˘÷¿',
  ],
}

/** A `%%` with no words after it, which Mermaid refuses. er-source-regressions.test.mjs covers it. */
const readByRelay = 'er-cases/preprocessing 13'

/** Mermaid's model keeps these two as entities. No case has another one, or a line break. */
const shown = (text) => text.replace('&amp;', '&').replace('&#35;', '#').trim()

const ends = {
  onlyOne: ['one', 'one'],
  zeroOrOne: ['maybe', 'one or none'],
  zeroOrMore: ['any', 'any number'],
  oneOrMore: ['some', 'at least one'],
  mdParent: ['none', undefined],
}
const keyNames = { PK: 'primary', FK: 'foreign', UK: 'unique' }

/** One case writes PK, UK, FK. The order of the marks isn't Mermaid's to say, so it isn't compared here. */
const rowsOf = ({ sections }) =>
  sections?.map(({ kind, rows }) => [
    kind,
    rows.map(({ keys, ...row }) => ({ ...row, ...(keys && { keys: keys.toSorted() }) })),
  ])
const fieldsOf = ({ attributes }) =>
  attributes.length
    ? [['fields', attributes.map(({ name, type, keys, comment }) => ({
        name,
        type,
        ...(keys.length && { keys: keys.map((key) => keyNames[key.toUpperCase()]).toSorted() }),
        ...(comment && { comment: shown(comment) }),
      }))]]
    : undefined

const sorted = (rows) => rows.toSorted((a, b) => (a[0] < b[0] ? -1 : 1))

function assertRead(source, model) {
  const { type, nodes, groups, edges, direction } = value(toView(value(parse(source))))
  const around = (name) => model.subgraphs.find(({ members }) => members.includes(name))?.name
  assert.deepEqual([type, direction], ['er', model.direction])
  assert.deepEqual(
    nodes.map((node) => [node.id, node.label, node.group, rowsOf(node)]),
    model.entities.map((entity) => [
      entity.name, shown(entity.alias || entity.name), around(entity.name) ?? null, fieldsOf(entity),
    ]),
  )
  const tables = new Set(model.entities.map(({ name }) => name))
  assert.deepEqual(
    sorted(groups.map(({ id, label, parent, nodes }) => [id, label, parent, nodes.toSorted()])),
    sorted(model.subgraphs.map(({ name, title, members }) => [
      name, shown(title), around(name), members.filter((member) => tables.has(member)).toSorted(),
    ])),
  )
  assert.deepEqual(
    edges.map(({ from, to, label, style, ends, endWords }) => [
      [from, ends.from, endWords.from], [to, ends.to, endWords.to], label, style,
    ]),
    model.relationships.map(({ from, to, label, identifying }) => [
      [from.name, ...ends[from.cardinality]], [to.name, ...ends[to.cardinality]],
      shown(label), identifying ? 'solid' : 'dotted',
    ]),
  )
}

/** The only problem in a source, with a range that fits its line and column. */
function refusal(source) {
  const parsed = parse(source)
  assert.equal(parsed.ok, false, 'Relay draws this')
  assert.equal(parsed.diagnostics.length, 1)
  const [{ code, severity, range, message, repair }] = parsed.diagnostics
  assert.equal(severity, 'error')
  assert.ok(message && repair)
  const { start, end, line, column } = range
  assert.equal(line, source.slice(0, start).split('\n').length)
  assert.equal(column, start - source.lastIndexOf('\n', start - 1))
  return { code, start, end, at: source.slice(start, end) }
}

const drawn = []
for (const { id, source } of [...cases, ...specs, ...examples]) {
  const { model, diagnostics } = parseEr(source)
  const error = diagnostics.find(({ severity }) => severity === 'error')
  if (id === readByRelay) continue
  if (error)
    test('Mermaid’s ' + id + ' is refused where Mermaid refuses it', () => {
      const { code, start, end } = refusal(source)
      // Mermaid points at a line break or past the end. Relay marks the last visible character before it.
      const last = source.slice(0, error.range.start).trimEnd().length
      const written = source.slice(error.range.start, error.range.end)
      // A range over several lines ends with its first.
      const [first] = written.split(/[\r\n]/, 1)
      const at = written.trim() ? [error.range.start, error.range.start + first.length] : [last - 1, last]
      assert.deepEqual([code, start, end], ['E_SYNTAX', ...at])
    })
  else if (exceptions[id])
    test('Mermaid’s ' + id + ' has something Relay doesn’t draw', () => {
      const { code, at } = refusal(source)
      // The place of a name includes its quotes, and the place of a text doesn't.
      assert.deepEqual([code, at.replace(/^"|"$/g, '')], exceptions[id])
    })
  else {
    drawn.push({ id, source })
    test('Mermaid’s ' + id + ' gives its tables, fields, links and subgraphs', () => {
      assertRead(source, model)
    })
  }
}

test('every ER diagram of Mermaid’s that Relay reads is drawn', async () => {
  const failed = []
  for (const { id, source } of drawn) {
    const compiled = await compile(source)
    if (!compiled.ok) failed.push([id, compiled.diagnostics[0].message])
  }
  assert.deepEqual([drawn.length, failed], [587, []])
})
