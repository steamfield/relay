/** Mermaid's class diagrams at 13.0.0: its parser cases, its v12 specs and the examples in its docs. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseClass } from '@mermaid-js/diagram-class/language'
import { compile } from '@steamfield/relay'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import cases from './mermaid/class-cases.json' with { type: 'json' }
import specs from './mermaid/class-v12-specs.json' with { type: 'json' }

const page = readFileSync(new URL('./mermaid/class-docs.md', import.meta.url), 'utf8')
const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source], index) => ({
  id: 'docs example ' + (index + 1),
  source,
}))

const spec = (number) => 'v12-specs/classDiagram.spec.ts#' + number
/** The same exception for several cases. */
const each = (ids, exception) => Object.fromEntries(ids.map((id) => [id, exception]))
const noClasses = ['E_SYNTAX', 'classDiagram']
/** Valid in Mermaid, and never drawn by Relay: the code, and the text it points at. */
const exceptions = {
  // A name alone on a line declares nothing, so these have no class.
  ...each([2, 3, 4, 5, 6].map((number) => 'class-cases/line separators ' + number), noClasses),
  ...each([7, 8, 9, 11, 19, 22, 23, 25, 26].map((number) => 'class-cases/lexer case ' + number), noClasses),
  // Only the word accTitle, which is a name when no colon follows it.
  'class-cases/lexer case 12': noClasses,
  // Only a click, on a class that isn't there.
  'class-cases/lexer case 15': noClasses,
  // Only a title or a description for screen readers.
  ...each([9, 10].map(spec), noClasses),
  // Only a note.
  'class-cases/line separators 9': noClasses,
  [spec(33)]: noClasses,
  ...each(Array.from({ length: 100 }, (_, index) => spec(36 + index)), noClasses),
  // Class1 is written in all four namespaces and belongs to the last, so the first three are empty.
  [spec(344)]: ['E_UNSUPPORTED', /^Namespace[123]$/],
  // A label with a tag, which Relay refuses in every type of diagram.
  'class-cases/line separators 13': ['E_UNSUPPORTED', '<b class="x">y</b>'],
  // The backtick never closes, so the name holds the line break after it.
  'class-cases/lexer case 18': ['E_UNSUPPORTED', '`A'],
  // Mermaid keeps the first `;` as part of the color, and it isn't a color Relay can read.
  'class-cases/lexer case 21': ['E_SYNTAX', '#f00;stroke:#0f0'],
}

/** The only entities and line breaks in these cases, and no blanks around a line. */
const shown = (text) =>
  text
    .replaceAll('&#35;', '#')
    .replaceAll('&quot;', '"')
    .replaceAll('&#9829;', '♥')
    .replace(/\s*(?:<br>|\n)\s*/g, '\n')
    .trim()
/** `List~List~int~~` as `List<List<int>>`. No case has two generics side by side in one text. */
const angled = (text) => {
  const half = text.split('~').length / 2
  let count = 0
  return shown(text).replace(/~/g, () => (++count < half ? '<' : '>'))
}

const visibilities = { '+': 'public', '-': 'private', '#': 'protected', '~': 'package' }
const marks = { public: '+', private: '-', protected: '#', package: '~' }
const classifiers = { $: { static: true }, '*': { abstract: true }, '': {} }
const methodOf = ({ name, parameters, returnType, visibility, classifier }) => ({
  name: `${angled(name)}(${angled(parameters)})`,
  ...(returnType && { type: angled(returnType) }),
  ...(visibility && { visibility: visibilities[visibility] }),
  ...classifiers[classifier],
})
const fieldOf = ({ visibility, name }) => visibility + angled(name).replace(/\s*:\s*/, ': ')

/**
 * Some of these fields are only text, such as `-- encrypted --`, so this checks that no word is lost.
 * `class-source.test.mjs` checks which word is the type.
 */
function assertFields(rows, attributes) {
  assert.equal(rows.length, attributes.length)
  for (const [index, { name, type, visibility }] of rows.entries()) {
    const mark = marks[visibility] ?? ''
    const readings = type ? [`${mark}${type} ${name}`, `${mark}${name}: ${type}`] : [mark + name]
    assert.ok(readings.includes(fieldOf(attributes[index])), readings.join(' or '))
  }
}

const ends = {
  none: 'none', extension: 'triangle', composition: 'diamond', aggregation: 'hollow-diamond',
  dependency: 'open', lollipop: 'none',
}
const words = {
  triangle: { solid: 'is a kind of', dotted: 'acts as' },
  diamond: { solid: 'is part of', dotted: 'is part of' },
  'hollow-diamond': { solid: 'belongs to', dotted: 'belongs to' },
  open: { solid: 'knows about', dotted: 'uses' },
  none: { solid: 'is linked to', dotted: 'is related to' },
}
const numbers = {
  1: 'one', '0..1': 'one or none', '*': 'any number', '0..*': 'any number', '1..*': 'at least one',
}
/** Mermaid counts the small parts of `bar ()-- foo` from 0. */
const named = (id, interfaces) => {
  const index = interfaces.findIndex((part) => part.id === id)
  return index < 0 ? id : 'interface ' + (index + 1)
}

function linkOf({ start, end, line, label }, interfaces) {
  const [from, to] = [ends[start.type], ends[end.type]]
  const both = from !== 'none' && to !== 'none'
  const written = {
    ...(start.multiplicity && { from: numbers[start.multiplicity] ?? shown(start.multiplicity) }),
    ...(end.multiplicity && { to: numbers[end.multiplicity] ?? shown(end.multiplicity) }),
  }
  return [
    named(start.id, interfaces), named(end.id, interfaces), line, { from, to },
    Object.keys(written).length ? written : undefined,
    label ?? (both ? '' : words[from === 'none' ? to : from][line]),
    label === undefined && !both ? true : undefined,
  ]
}

const sorted = (rows) => rows.toSorted((a, b) => (a[0] < b[0] ? -1 : 1))

function assertRead(source, model) {
  const { type, nodes, groups, edges, direction } = value(toView(value(parse(source))))
  const { classes, interfaces, namespaces, notes, relations } = model
  assert.deepEqual([type, direction], ['class', model.direction])
  const shaped = (shape) => nodes.filter((node) => node.shape === shape)
  assert.deepEqual(
    shaped('square').map(({ id, label, group, subtitle }) => [id, label, group, subtitle]),
    classes.map(({ id, label, type, parent, annotations }) => [
      id, (shown(label) || id) + (type && `<${type}>`), parent ?? null, annotations.join(', '),
    ]),
  )
  for (const [index, { sections = [] }] of shaped('square').entries()) {
    const { attributes, methods } = classes[index]
    const rowsOf = (kind) => sections.find((section) => section.kind === kind)?.rows ?? []
    assertFields(rowsOf('fields'), attributes)
    assert.deepEqual(rowsOf('methods'), methods.map(methodOf))
  }
  assert.deepEqual(
    shaped('round').map(({ id, label, sections }) => [id, label, sections]),
    interfaces.map(({ id, label }) => [named(id, interfaces), label, undefined]),
  )
  assert.deepEqual(
    shaped('note').map(({ label, attached }) => [label, attached]),
    // One case has a note with only a line break, which there is nothing to draw of.
    notes.filter(({ text }) => text.trim()).map(({ text, class: about }) => [shown(text), about]),
  )
  assert.equal(nodes.length, ['square', 'round', 'note'].flatMap(shaped).length)
  assert.deepEqual(
    sorted(groups.map(({ id, label, parent }) => [id, label, parent])),
    sorted(namespaces.map(({ id, label, parent }) => [id, shown(label), parent])),
  )
  assert.deepEqual(
    edges.map(({ from, to, style, ends, endWords, label, relation }) => [
      from, to, style, ends, endWords, label, relation,
    ]),
    relations.map((link) => linkOf(link, interfaces)),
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
  const { model, diagnostics } = parseClass(source)
  const error = diagnostics.find(({ severity }) => severity === 'error')
  if (error)
    test('Mermaid’s ' + id + ' is refused where Mermaid refuses it', () => {
      const { code, start, end } = refusal(source)
      // Mermaid points at a line break or past the end. Relay marks the last visible character before it.
      const last = source.slice(0, error.range.start).trimEnd().length
      const written = source.slice(error.range.start, error.range.end)
      // A range over several lines ends with its first.
      const [first] = written.split(/[\r\n]/, 1)
      const at = written.trim()
        ? [error.range.start, error.range.start + first.trimEnd().length]
        : [last - 1, last]
      assert.deepEqual([code, start, end], ['E_SYNTAX', ...at])
    })
  else if (exceptions[id])
    test('Mermaid’s ' + id + ' has something Relay doesn’t draw', () => {
      const [code, text] = exceptions[id]
      const found = refusal(source)
      assert.equal(found.code, code)
      if (text instanceof RegExp) assert.match(found.at, text)
      else assert.equal(found.at, text)
    })
  else {
    drawn.push({ id, source })
    test('Mermaid’s ' + id + ' gives its classes, members, links, notes and namespaces', () => {
      assertRead(source, model)
    })
  }
}

test('every class diagram of Mermaid’s that Relay reads is drawn', async () => {
  const failed = []
  for (const { id, source } of drawn) {
    const compiled = await compile(source)
    if (!compiled.ok) failed.push([id, compiled.diagnostics[0].message])
  }
  assert.deepEqual([drawn.length, failed], [313, []])
})
