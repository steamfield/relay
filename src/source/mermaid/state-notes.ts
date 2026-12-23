/** Places an attached note beside its state or directly inside its composite state. */
import type { StateNoteStmt, StateStmt } from '@mermaid-js/diagram-state/language'
import { fail } from '../syntax.mjs'
import type { Locate } from './parse.js'
import { afterColon, readText } from './reading.js'
import type { StateGraph } from './state.js'

/** Mermaid gives an attached note one child, the state mention with its own range. */
export function noteTarget(note: StateNoteStmt) {
  return note.children![0] as StateStmt
}

/**
 * Records a note without adding an edge. The drawing chooses which side has room.
 * @returns A warning when the note has no text.
 * @throws A positioned diagnostic for a note on a mark or text the drawing can't hold.
 */
export function addNote(graph: StateGraph, statement: StateNoteStmt, source: string, locate: Locate) {
  const { target, text, range } = statement
  const { nameRange } = noteTarget(statement)
  const state = graph.nodes.find((node) => node.id === target)
  if (target === '[*]' || state?.mark)
    fail('E_UNSUPPORTED', locate(nameRange), 'A mark can’t have a note.', 'Attach the note to a state.')
  const written = source.slice(nameRange.end, range.end)
  const at = /^\s*:/.test(written)
    ? afterColon(source, nameRange.end, range.end)
    : { start: nameRange.end + written.search(/\S/), end: range.end }
  const label = readText(text, at, locate, 200)
  if (!label.text) return {
    code: 'EMPTY_NOTE', range,
    message: 'Relay leaves out a note without text.',
    repair: 'Write the note after the colon or on the lines before end note.',
  }
  const id = 'note ' + (graph.nodes.filter((node) => node.attached).length + 1)
  const idRange = locate({ start: range.start, end: range.start + 'note'.length })
  graph.nodes.push({
    id, idRange, range: locate(range), label: label.text, labelRange: label.range,
    declared: true, shape: 'note', attached: target, group: state ? state.group : target,
  })
}
