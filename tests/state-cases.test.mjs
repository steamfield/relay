/** Mermaid's state diagrams at 13.0.0: its parser cases, its v12 specs and the examples in its docs. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseState } from '@mermaid-js/diagram-state/language'
import { compile } from 'relay-diagrams'
import { parse, toView } from 'relay-diagrams/source'
import { value } from './fixtures.mjs'
import cases from './mermaid/state-cases.json' with { type: 'json' }
import specs from './mermaid/state-v12-specs.json' with { type: 'json' }

const page = readFileSync(new URL('./mermaid/state-docs.md', import.meta.url), 'utf8')
const examples = [...page.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, source], index) => ({
  id: 'docs example ' + (index + 1),
  source,
}))

/**
 * Valid in Mermaid, and drawn from phase 2 of Plans/mermaid-structure.md: notes, regions, colors and a group's link to itself. Until
 * then each is refused at the text here. Phase 2 deletes this list and its test, and nothing else.
 */
const phaseTwo = {
  'state-cases/edge/crlf': 'note',
  'state-cases/edge/entity in note': 'note',
  'state-cases/edge/note id with comment': 'note',
  'state-cases/edge/style semicolon drop': 'style',
  'state-cases/edge/class forms': 'class',
  'state-cases/edge/style ids': 'style',
  'state-cases/edge/note end forms': 'note',
  'state-cases/edge/note odd text': 'note',
  'v12-specs/parser/state-parser.spec.js#14': 'note',
  'v12-specs/parser/state-parser.spec.js#15': 'note',
  'v12-specs/parser/state-style.spec.js#1': 'classDef',
  'v12-specs/parser/state-style.spec.js#2': 'classDef',
  'v12-specs/parser/state-style.spec.js#3': 'classDef',
  'v12-specs/parser/state-style.spec.js#4': 'classDef',
  'v12-specs/parser/state-style.spec.js#5': 'classDef',
  'v12-specs/parser/state-style.spec.js#22': 'style',
  'v12-specs/parser/state-style.spec.js#23': 'style',
  'v12-specs/parser/state-style.spec.js#24': 'style',
  'v12-specs/stateDiagram-colorIndex.spec.ts#3': '--',
  'v12-specs/stateDiagram-colorIndex.spec.ts#5': '--',
  'v12-specs/stateDiagram-colorIndex.spec.ts#6': 'classDef',
  'v12-specs/stateDiagram-colorIndex.spec.ts#7': '--',
  'v12-specs/stateDiagram-colorIndex.spec.ts#8': 'classDef',
  'v12-specs/stateDiagram-colorIndex.spec.ts#9': 'style',
  'v12-specs/stateDiagram-v2.spec.js#22': '--',
  'v12-specs/stateDiagram-v2.spec.js#23': '--',
  'v12-specs/stateDiagram-v2.spec.js#25': 'note',
  'v12-specs/stateDiagram-v2.spec.js#26': 'note',
  'v12-specs/stateDiagram-v2.spec.js#29': 'note',
  'v12-specs/stateDiagram.spec.js#22': '--',
  'v12-specs/stateDiagram.spec.js#23': '--',
  'v12-specs/stateDiagram.spec.js#25': 'note',
  'v12-specs/stateDiagram.spec.js#26': 'note',
  'v12-specs/stateDiagram.spec.js#29': 'note',
  'v12-specs/stateNoteEdge.spec.ts#1': 'note',
  'v12-specs/stateNoteNode.spec.js#1': 'note',
  'v12-docs/stateDiagram.md#16': 'note',
  'v12-docs/stateDiagram.md#17': '--',
  'v12-docs/stateDiagram.md#20': 'classDef',
  'v12-docs/stateDiagram.md#21': 'classDef',
  'v12-docs/stateDiagram.md#22': 'classDef',
  'docs example 13': 'note',
  'docs example 14': '--',
  'docs example 17': 'classDef',
  'docs example 18': 'classDef',
  'docs example 19': 'classDef',
  // A composite state that links to itself.
  'v12-specs/stateDiagram-colorIndex.spec.ts#10': 'Loop --> Loop',
  'v12-specs/stateDiagram-v2.spec.js#20': 'State3 --> State3 : Failed',
  'v12-specs/stateDiagram-v2.spec.js#30': 'Active --> Active: LOG',
  'v12-specs/stateDiagram.spec.js#20': 'State3 --> State3 : Failed',
}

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
  // Only colors. These are in the list above until phase 2.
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

/** Mermaid calls the start of A `A_start`, which an author can write too. Relay calls it `start of A`. */
function namer({ states }) {
  const marks = states.filter(({ kind }) => kind === 'start' || kind === 'end')
  const names = new Map(marks.map(({ id, kind, parent }) => [id, kind + ' of ' + (parent ?? 'diagram')]))
  return (id) => names.get(id) ?? id
}

const sorted = (rows) => rows.toSorted((a, b) => (a[0] < b[0] ? -1 : 1))

function assertDrawn(source, model) {
  const { nodes, groups, edges, direction } = value(toView(value(parse(source))))
  const named = namer(model)
  const states = model.states.filter(({ kind }) => kind !== 'composite')
  assert.deepEqual(
    nodes.map(({ id, mark, group }) => [id, mark ?? 'plain', group]),
    states.map(({ id, kind, parent }) => [named(id), kind, parent ?? null]),
  )
  assert.deepEqual(
    sorted(groups.map(({ id, label, parent, nodes }) => [id, label, parent, nodes.toSorted()])),
    sorted(
      model.states
        .filter(({ kind }) => kind === 'composite')
        .map(({ id, descriptions, parent }) => {
          const members = states.filter((state) => state.parent === id).map((state) => named(state.id))
          return [id, lines(descriptions[0] ?? id), parent, members.toSorted()]
        }),
    ),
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
  else if (phaseTwo[id])
    test('Mermaid’s ' + id + ' is refused at ' + phaseTwo[id] + ' until phase 2', () => {
      const { code, at } = refusal(source)
      assert.deepEqual([code, at], ['E_UNSUPPORTED', phaseTwo[id]])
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
