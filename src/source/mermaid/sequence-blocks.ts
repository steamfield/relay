/** Reads what a sequence has besides messages: blocks, notes, boxes, bars, and parts that start or end. */
import type {
  SequenceActivationStmt,
  SequenceBoxStmt,
  SequenceFragmentStmt,
  SequenceNoteStmt,
  SequenceParticipantStmt,
  SequenceRectStmt,
  SequenceSectionStmt,
  SequenceStatementNode,
} from '@mermaid-js/diagram-sequence/language'
import { oneLine, type Branch, type SequenceItem, type Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import type { Range } from './parse.js'
import type { Reading, SequenceGraph } from './sequence.js'
import { labelIn, textRange, warn, warnCutText } from './sequence-text.js'
import { writtenColor } from './styles.js'

/** Where the next item goes, and how many blocks and grounds are around it. */
export interface Place {
  items: SequenceItem[]
  /** The blocks around it, without the grounds. */
  blocks: number
  /** The blocks and the grounds around it. */
  depth: number
}
type ReadInside = (statements: readonly SequenceStatementNode[], place: Place) => void

/** `depth`, `branches` and `items` are as much as a published sequence can hold. */
const limits = {
  blocks: 4,
  depth: 8,
  branches: 60,
  items: 900,
  note: 200,
  heading: 200,
  box: 80,
}

/** Finds the word that opens a statement. */
export function keywordRange({ source }: Reading, { start }: Range): Range {
  return { start, end: start + /^\w+/.exec(source.slice(start))![0].length }
}

/** Names the next item or branch in source order. */
export function nextKey(reading: Pick<Reading, 'graph' | 'keys' | 'locate'>, statement: Range): string {
  if (reading.keys === limits.items)
    fail(
      'E_LIMIT',
      reading.locate(statement),
      'A sequence can have up to ' + limits.items + ' notes, bars, branches and state labels.',
      'Split the explanation.',
    )
  reading.keys++
  const key = 'item-' + reading.keys
  reading.graph.positions.set(key, statement)
  return key
}

/** When a # follows the keyword, Mermaid puts an empty heading after the comment. */
function warnCutHeading(reading: Reading, statement: Range) {
  const { source, locate, headings, notices } = reading
  const heading = headings.get(statement.start)
  const written = heading && heading.end > heading.start ? heading : keywordRange(reading, statement)
  warnCutText(source, written, notices, locate)
}

function headingText(reading: Reading, statement: Range) {
  const { source, locate, headings } = reading
  const range = headings.get(statement.start)
  warnCutHeading(reading, statement)
  if (!range) return ''
  return labelIn(source, range, limits.heading, locate).text
}

function checkDepth(reading: Reading, statement: Range, { depth }: Place) {
  if (depth === limits.depth)
    fail(
      'E_LIMIT',
      reading.locate(keywordRange(reading, statement)),
      'Blocks and rects can be up to ' + limits.depth + ' deep together.',
      'Split the explanation.',
    )
}

const isSection = (statement: SequenceStatementNode): statement is SequenceSectionStmt =>
  statement.type === 'Section'

/** Reads a block. In Mermaid's tree the first branch has no node of its own, and the later ones come last. */
export function readFragment(
  reading: Reading,
  { range, fragment, children }: SequenceFragmentStmt,
  place: Place,
  readInside: ReadInside,
) {
  const opening = reading.locate(keywordRange(reading, range))
  if (place.blocks === limits.blocks)
    fail('E_LIMIT', opening, 'Blocks can be up to ' + limits.blocks + ' deep.', 'Split the explanation.')
  checkDepth(reading, range, place)
  const later = children.filter(isSection)
  if (later.length >= limits.branches)
    fail(
      'E_LIMIT',
      opening,
      'A block can have up to ' + limits.branches + ' branches.',
      'Split the explanation.',
    )
  const first = { range, children: children.filter((child) => !isSection(child)) }

  const key = nextKey(reading, range)
  const branches: Branch[] = []
  for (const section of [first, ...later]) {
    const items: SequenceItem[] = []
    branches.push({ key: nextKey(reading, section.range), text: headingText(reading, section.range), items })
    readInside(section.children, { items, blocks: place.blocks + 1, depth: place.depth + 1 })
  }
  place.items.push({ type: 'block', key, kind: fragment === 'par_over' ? 'par' : fragment, branches })
}

/** Keeps each heading's own fill and the first mention of its color for a legend. */
function headingColor({ source, locate, graph }: Reading, { start, end }: Range) {
  const color = source.slice(start, end).trimEnd()
  const fill = writtenColor(color, locate({ start, end: start + color.length }), color)
  const paint = { fill }
  if (!graph.styles.classes.has(color)) graph.styles.classes.set(color, paint)
  return paint
}

/** Warns about a hex color after `box` or `rect`, which never reaches Mermaid's tree, and tells whether it did. */
function warnLostColor({ source, locate, notices }: Reading, { start }: Range) {
  const written = /^\w+[ \t]+(#[\da-f]{3,8})\b/i.exec(source.slice(start, start + 40))
  if (!written) return false
  const end = start + written[0].length
  warn(
    notices, 'hex color', locate({ start: end - written[1].length, end }),
    'Mermaid reads # as the start of a comment, so it drops the rest of this line.',
    'Use a color name or rgb().',
  )
  return true
}

/** Reads the ground a `rect` puts under its messages. */
export function readGround(
  reading: Reading,
  { range, children }: SequenceRectStmt,
  place: Place,
  readInside: ReadInside,
) {
  checkDepth(reading, range, place)
  const color = reading.headings.get(range.start)
  const key = nextKey(reading, range)
  if (color && reading.source.slice(color.start, color.end).trim())
    reading.graph.styles.grounds.set(key, headingColor(reading, color))
  else warnLostColor(reading, range)
  const items: SequenceItem[] = []
  place.items.push({ type: 'ground', key, items })
  readInside(children, { items, blocks: place.blocks, depth: place.depth + 1 })
}

/** Reads a note. Mermaid takes one without text, which would draw as an empty sheet. */
export function readNote(reading: Reading, statement: SequenceNoteStmt, { items }: Place) {
  const { source, locate, notices } = reading
  const { range, placement: side, children } = statement
  const { text } = labelIn(source, textRange(source, range), limits.note, locate)
  if (!text) {
    warn(
      notices, 'empty note', locate(range),
      'Relay leaves out a note without text.',
      'Write its text after the colon.',
    )
    return
  }
  const parts = children.map(({ name }) => name)
  items.push({ type: 'note', key: nextKey(reading, range), side, parts, text })
}

/** Reads `activate` and `deactivate`. Neither gives a participant its column. */
export function readActivation(reading: Reading, statement: SequenceActivationStmt, { items }: Place) {
  const { locate, model, graph } = reading
  const { participant: part, nameRange, active: on, range } = statement
  const named = locate(nameRange)
  if (!model.participants.some(({ id }) => id === part))
    fail('E_REFERENCE', named, 'No participant is called ' + part + '.', 'Declare it, or use the name of one.')
  graph.mentions.push({ id: part, range: named })
  items.push({ type: 'busy', key: nextKey(reading, range), part, on })
}

/** Reads `create` or `destroy`. A message has to carry it out, so `reading` keeps the name until one does. */
export function readLifeChange(reading: Reading, statement: SequenceParticipantStmt, { items }: Place) {
  const { name: part, nameRange, range, create } = statement
  const named = reading.locate(nameRange)
  // A created part is mentioned where it's declared.
  if (!create) reading.graph.mentions.push({ id: part, range: named })
  reading.awaiting.push({ part, range: named, created: !!create })
  items.push({ type: create ? 'create' : 'end', key: nextKey(reading, range), part })
}

/** Lets a message do what the `create` and `destroy` lines above it say. Mermaid checks its participants. */
export function settleLifeChanges(reading: Reading, from: string, to: string) {
  const own = reading.awaiting.find(({ created }) => created && from === to)
  if (own)
    fail(
      'E_CONFLICT',
      own.range,
      'A participant can’t send the message that creates it.',
      'Create it with a message from another participant.',
    )
  // Mermaid only checks the last `destroy` above a message, and forgets the ones before it.
  const other = reading.awaiting.find(({ part }) => part !== from && part !== to)
  refuseUnsettled({ awaiting: other ? [other] : [] })
  reading.awaiting = []
}

/** @throws A positioned diagnostic when no message does what a `create` or `destroy` says. */
export function refuseUnsettled({ awaiting: [waiting] }: Pick<Reading, 'awaiting'>) {
  if (!waiting) return
  const { part, range, created } = waiting
  const verb = created ? 'creates' : 'destroys'
  const repair = 'Add the message that ' + verb + ' it below.'
  fail('E_REFERENCE', range, 'No message ' + verb + ' ' + part + '.', repair)
}

/** Takes the color off the front of a box's heading. Mermaid reads `transparent` as no color. */
function boxLabelRange(reading: Reading, { range, color }: SequenceBoxStmt): Range | undefined {
  const { source, headings } = reading
  const heading = headings.get(range.start)
  if (!warnLostColor(reading, range)) warnCutHeading(reading, range)
  if (!heading) return
  const written = color ?? /^transparent(?=\s|$)/.exec(source.slice(heading.start, heading.end))?.[0]
  if (!written) return heading
  const start = source.indexOf(written, heading.start)
  const end = start + written.length
  // A box can share its label with another box. Use its position until nameBoxes assigns IDs.
  if (color) reading.graph.styles.groups.set(String(range.start), headingColor(reading, { start, end }))
  return { start: end, end: heading.end }
}

/** Reads a box and the participants in it. `nameBoxes` settles its ID when every name is known. */
export function readBox(reading: Reading, statement: SequenceBoxStmt, place: Place, readInside: ReadInside) {
  const { source, locate, model, graph } = reading
  const { range, id, children } = statement
  const labelRange = boxLabelRange(reading, statement)
  const read = labelRange && labelIn(source, labelRange, limits.box, locate)
  const named = read?.text ? { label: oneLine(read.text), labelRange: read.range } : { label: '' }
  const idRange: Span = named.labelRange ?? locate(keywordRange(reading, range))
  // Mermaid lists a participant twice when the box declares it twice.
  const nodes = [...new Set(model.boxes.find(({ ast }) => ast === id)!.participants)]
  if (!nodes.length)
    fail(
      'E_UNSUPPORTED',
      idRange,
      'Relay can’t draw ' + source.slice(idRange.start, idRange.end) + ', a box without participants.',
      'Declare a participant in it, or remove it.',
    )
  readInside(children, place)
  graph.groups.push({ id: named.label, ...named, idRange, range: locate(range), nodes })
}

/** Gives a box its name as its ID, or a number when it has no name or something else has the same one. */
export function nameBoxes({ groups, nodes, mentions, styles }: SequenceGraph) {
  const headings = styles.groups
  styles.groups = new Map()
  const participants = new Set(nodes.map(({ id }) => id))
  const labels = groups.map(({ label }) => label)
  const used = new Set([...participants, ...labels])
  let number = 1
  for (const box of groups) {
    const { label } = box
    if (label && !participants.has(label) && labels.filter((other) => other === label).length === 1) {
      mentions.push({ id: label, range: box.idRange })
    } else {
      while (used.has('box-' + number)) number++
      box.id = 'box-' + number++
      box.generated = true
    }
    const paint = headings.get(String(box.range.start))
    if (paint) styles.groups.set(box.id, paint)
    for (const part of nodes) if (box.nodes.includes(part.id)) part.group = box.id
  }
  gatherBoxes(nodes)
}

/** Moves the participants of a box next to its first one, so its frame has nobody else in it. */
function gatherBoxes(nodes: SequenceGraph['nodes']) {
  const boxed = (id: string) => nodes.filter(({ group }) => group === id)
  const gathered = nodes.flatMap((node) => {
    if (!node.group) return [node]
    const members = boxed(node.group)
    return node === members[0] ? members : []
  })
  nodes.splice(0, nodes.length, ...gathered)
}
