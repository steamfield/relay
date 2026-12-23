/** Reads what a sequence has besides messages: blocks, notes, boxes, bars, menus, and parts that start or end. */
import type {
  SequenceActivationStmt,
  SequenceBoxStmt,
  SequenceFragmentStmt,
  SequenceMenuStmt,
  SequenceNoteStmt,
  SequenceParticipantStmt,
  SequenceRectStmt,
  SequenceSectionStmt,
  SequenceStatementNode,
} from '@mermaid-js/diagram-sequence/language'
import { readColor } from '../../color/value.js'
import { oneLine, type Branch, type SequenceItem, type Span } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { readLines } from './labels.js'
import type { Range } from './parse.js'
import type { Reading, SequenceGraph } from './sequence.js'
import { labelIn, textRange, warn } from './sequence-text.js'

/** Where the next item goes, and how many blocks and grounds are around it. */
export interface Place {
  items: SequenceItem[]
  /** The blocks around it, without the grounds. */
  blocks: number
  /** The blocks and the grounds around it. */
  depth: number
}
type ReadInside = (statements: readonly SequenceStatementNode[], place: Place) => void

/** `depth`, `branches`, `items` and `address` are as much as a published sequence can hold. */
const limits = {
  blocks: 4,
  depth: 8,
  branches: 60,
  items: 900,
  links: 60,
  note: 200,
  heading: 200,
  box: 80,
  linkName: 80,
  address: 2048,
}

/** Colors are only checked here, so what is behind a see-through one doesn't matter. */
const anyPaper = '#ffffff'

/** Finds the word that opens a statement. */
function keywordRange({ source }: Reading, { start }: Range): Range {
  return { start, end: start + /^\w+/.exec(source.slice(start))![0].length }
}

/** Names the next item or branch in source order. */
export function nextKey(reading: Reading, statement: Range): string {
  if (reading.keys === limits.items)
    fail(
      'E_LIMIT',
      reading.locate(statement),
      'A sequence can have up to ' + limits.items + ' notes, bars and branches.',
      'Split the explanation.',
    )
  reading.keys++
  return 'item-' + reading.keys
}

function headingText(reading: Reading, statement: Range) {
  const { source, locate, headings } = reading
  const range = headings.get(statement.start)
  return range ? labelIn(source, range, limits.heading, locate).text : ''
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

/** Checks a color that isn't drawn yet, and warns about it once for each kind of statement. */
function checkColor({ source, locate, notices }: Reading, range: Range, kind: 'box' | 'rect') {
  const written = source.slice(range.start, range.end)
  if (!readColor(written, anyPaper))
    fail(
      'E_SYNTAX',
      locate(range),
      'Relay can’t read the color ' + written + '.',
      'Use a CSS color name, rgb() or hsl().',
    )
  warn(
    notices, kind + ' color', locate(range),
    'Relay doesn’t draw the color of a ' + kind + ' yet.',
    'Remove the color, or keep it for Mermaid.',
  )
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
  if (color) checkColor(reading, color, 'rect')
  const items: SequenceItem[] = []
  place.items.push({ type: 'ground', key: nextKey(reading, range), items })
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
  reading.awaiting = []
}

/** @throws A positioned diagnostic when no message follows the last `create` or `destroy`. */
export function refuseUnsettled({ awaiting: [waiting] }: Reading) {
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
  if (!heading) return
  const written = color ?? /^transparent(?=\s|$)/.exec(source.slice(heading.start, heading.end))?.[0]
  if (!written) return heading
  const start = source.indexOf(written, heading.start)
  const end = start + written.length
  if (color) checkColor(reading, { start, end }, 'box')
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
export function nameBoxes({ groups, nodes, mentions }: SequenceGraph) {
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
    for (const part of nodes) if (box.nodes.includes(part.id)) part.group = box.id
  }
}

/** Tells whether an address is http, https, mailto or relative. A blank could hide another scheme. */
const isSafe = (href: string) =>
  !!href &&
  !/[\s\p{Cc}]/u.test(href) &&
  (/^(?:https?|mailto):/i.test(href) || !/^[a-z][a-z\d+.-]*:/i.test(href))

/** Reads one entry of a menu, or returns nothing when it has no name or an address Relay doesn't list. */
function readMenuLink({ locate }: Reading, label: string, href: unknown, range: Range) {
  if (typeof href !== 'string' || !isSafe(href)) return
  // Mermaid has already turned #35; into &#35; in both.
  const decode = (text: string, limit: number) =>
    readLines({ text, markdown: false, range }, limit, locate).text
  const link = { label: oneLine(decode(label, limits.linkName)), href: decode(href, limits.address) }
  if (link.label && isSafe(link.href)) return link
}

/** Reads `link` and `links` for the text version. `properties` and `details` have no place in it. */
export function readMenu(reading: Reading, statement: SequenceMenuStmt) {
  const { source, locate, notices, graph } = reading
  const { type, participant: part, range, text, links = {} } = statement
  if (type === 'Properties' || type === 'Details') {
    const keyword = locate(keywordRange(reading, range))
    const message = 'Relay ignores ' + type.toLowerCase() + '.'
    warn(notices, type, keyword, message, 'Remove it, or keep it for Mermaid.')
    return
  }
  const written = text ? textRange(source, range) : range
  // Mermaid makes a name out of the address when `link` has no name before an @.
  const nameless = type === 'Link' && text.indexOf('@') < 1
  for (const [label, href] of Object.entries(links)) {
    const link = nameless ? undefined : readMenuLink(reading, label, href, written)
    if (!link) {
      warn(
        notices, 'link', locate(written),
        'Relay leaves out a link without a name or a safe address.',
        'Write a name, and an http, https, mailto or relative address.',
      )
      continue
    }
    const listed = (graph.sequence.links ??= [])
    if (listed.length === limits.links)
      fail(
        'E_LIMIT',
        locate(written),
        'A sequence can have up to ' + limits.links + ' links in menus.',
        'Remove some of them.',
      )
    listed.push({ part, ...link })
  }
}
