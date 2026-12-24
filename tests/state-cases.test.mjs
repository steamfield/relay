/** Mermaid's state diagrams at 13.0.0: its parser cases, its v12 specs and the examples in its docs. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseState } from '@mermaid-js/diagram-state/language'
import { compile } from '@steamfield/relay'
import { parse, toView } from '@steamfield/relay/source'
import { value } from './fixtures.mjs'
import cases from './mermaid/state-cases.json' with { type: 'json' }
import specs from './mermaid/state-v12-specs.json' with { type: 'json' }

const page = readFileSync(new URL('./mermaid/state-docs.md', import.meta.url), 'utf8')
const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source], index) => ({
  id: 'docs example ' + (index + 1),
  source,
}))

const noStates = ['E_SYNTAX', 'stateDiagram-v2']
/** Valid in Mermaid, and never drawn by Relay: the code, and the text it points at. */
const exceptions = {
  // A header in capitals isn't a state diagram to Mermaid's own detector, only to its parser.
  'state-cases/edge/uppercase keywords': ['E_SYNTAX', 'STATEDIAGRAM-V2'],
  // The composite state Q has nothing in it.
  'state-cases/edge/state forms': ['E_UNSUPPORTED', 'Q'],
  // Mermaid reads only the two directions in this link's text, so there is no state.
  'state-cases/edge/direction anywhere': noStates,
  // Only marks.
  'state-cases/edge/fork join choice': noStates,
  // Only a title for screen readers.
  'state-cases/edge/acc at end': noStates,
  // Only colors.
  'state-cases/edge/style semicolon drop': noStates,
  'state-cases/edge/class forms': noStates,
  'state-cases/edge/style ids': noStates,
  'v12-specs/parser/state-style.spec.js#1': noStates,
  'v12-specs/parser/state-style.spec.js#2': noStates,
  'v12-specs/parser/state-style.spec.js#3': noStates,
  'v12-specs/parser/state-style.spec.js#4': noStates,
  'v12-specs/parser/state-style.spec.js#5': noStates,
  // Only a header.
  'v12-specs/parser/state-style.spec.js#6': noStates,
  'v12-specs/parser/state-style.spec.js#9': noStates,
  'v12-specs/stateRenderer-v3-unified.spec.js#1': ['E_SYNTAX', 'stateDiagram'],
  // `state foo` alone declares nothing, and a floating note isn't drawn.
  'v12-specs/stateDiagram-v2.spec.js#28': noStates,
  'v12-specs/stateDiagram.spec.js#28': ['E_SYNTAX', 'stateDiagram'],
}

/** Relay gives the drawing a newline for each way Mermaid writes one. */
const lines = (text) => text.replace(/\s*(?:<br\s*\/?>|\\n|\n)\s*/gi, '\n')

/** Mermaid's regions with something in them, counted again for each composite state. */
function regionsOf({ regions, states }) {
  const filled = regions.filter(({ id }) => states.some(({ parent }) => parent === id))
  return filled.map(({ id, parent }) => {
    const together = filled.filter((region) => region.parent === parent)
    return { id, parent, index: together.findIndex((region) => region.id === id) + 1, count: together.length }
  })
}

/**
 * Mermaid calls the start of A `A_start`, which an author can write too. Relay calls it `start of A`, or
 * `start of A 1` in the first region, which is `A:region1` to Mermaid and `A region 1` to Relay.
 */
function namer(model) {
  const regions = new Map(regionsOf(model).map((region) => [region.id, region]))
  const names = new Map([...regions].map(([id, { parent, index }]) => [id, parent + ' region ' + index]))
  for (const { id, kind, parent } of model.states) {
    if (kind !== 'start' && kind !== 'end') continue
    const region = regions.get(parent)
    names.set(id, kind + ' of ' + (region ? region.parent + ' ' + region.index : (parent ?? 'diagram')))
  }
  return (id) => names.get(id) ?? id
}

/** Mermaid's notes as Relay's rows. One about a composite state is in it, any other beside its state. */
const notesOf = ({ notes, states }, named) =>
  notes.map(({ target, text }, index) => {
    const { kind, parent } = states.find(({ id }) => id === target)
    const group = kind === 'composite' ? target : parent
    // The only entity in the notes of these cases.
    const label = lines(text).replace('&semi;', ';')
    return ['note ' + (index + 1), label, named(target), group ? named(group) : null]
  })

const sorted = (rows) => rows.toSorted((a, b) => (a[0] < b[0] ? -1 : 1))

function assertDrawn(source, model) {
  const { nodes, groups, edges, direction } = value(toView(value(parse(source))))
  const named = namer(model)
  const states = model.states.filter(({ kind }) => kind !== 'composite')
  const notes = notesOf(model, named)
  const isNote = ({ shape }) => shape === 'note'
  assert.deepEqual(
    nodes.filter((node) => !isNote(node)).map(({ id, mark, group }) => [id, mark ?? 'plain', group]),
    states.map(({ id, kind, parent }) => [named(id), kind, parent ? named(parent) : null]),
  )
  assert.deepEqual(
    nodes.filter(isNote).map(({ id, label, attached, group }) => [id, label, attached, group]),
    notes,
  )
  const membersOf = (id) =>
    [
      ...states.filter(({ parent }) => parent === id).map((state) => named(state.id)),
      ...notes.filter(([, , , group]) => group === named(id)).map(([note]) => note),
    ].toSorted()
  assert.deepEqual(
    sorted(
      groups.map(({ id, label, parent, nodes, region }) => [id, label, parent, nodes.toSorted(), region]),
    ),
    sorted([
      ...model.states
        .filter(({ kind }) => kind === 'composite')
        .map(({ id, descriptions, parent }) =>
          [id, lines(descriptions[0] ?? id), parent && named(parent), membersOf(id), undefined]),
      ...regionsOf(model).map(({ id, parent, index, count }) =>
        [named(id), 'Together, ' + index + ' of ' + count, parent, membersOf(id), { index, count }]),
    ]),
  )
  assert.deepEqual(
    edges.map(({ from, to, label }) => [from, to, label]),
    model.transitions.map(({ from, to, label }) => [named(from), named(to), lines(label)]),
  )
  assert.equal(direction, model.direction)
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

for (const { id, source } of [...cases, ...specs, ...examples]) {
  const { model, diagnostics } = parseState(source)
  const error = diagnostics.find(({ severity }) => severity === 'error')
  if (error)
    test('Mermaid’s ' + id + ' is refused where Mermaid refuses it', () => {
      const { code, start, end } = refusal(source)
      // Mermaid points at a line break or past the end. Relay marks the last visible character before it.
      const last = source.slice(0, error.range.start).trimEnd().length
      const at = source.slice(error.range.start, error.range.end).trim()
        ? [error.range.start, error.range.end]
        : [last - 1, last]
      assert.deepEqual([code, start, end], ['E_SYNTAX', ...at])
    })
  else if (exceptions[id])
    test('Mermaid’s ' + id + ' has nothing Relay can draw', () => {
      const { code, at } = refusal(source)
      assert.deepEqual([code, at], exceptions[id])
    })
  else
    test('Mermaid’s ' + id + ' gives its states, links and composite states, and is drawn', async () => {
      assertDrawn(source, model)
      value(await compile(source))
    })
}
