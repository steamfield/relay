/** Names, limits, group directions and warnings shared by readers of Mermaid's model. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import type { Span } from '../../contract.js'
import { groupsAround, partsWithin } from '../../groups.js'
import { groupLevels, shortLabel } from '../../payload/limits.js'
import type { Places } from '../gantt/schedule.js'
import { inOrder, thenLines, type Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { readLines } from './labels.js'
import { codeOf, type GanttTree, type Locate, type Range } from './parse.js'
import { readPreamble } from './preamble.js'
import { noStyles } from './styles.js'

/**
 * Records an ID exactly where it was written, including a repeated mention.
 * @throws A positioned diagnostic if a name can't be used as an ID.
 */
export function mention(graph: Graph, id: string, range: Span) {
  if (!id || /\p{Cc}/u.test(id))
    fail('E_UNSUPPORTED', range, 'An ID needs text without control characters.', 'Give it another name.')
  graph.mentions.push({ id, range })
}

/**
 * Stops at the first item over the limit.
 * @throws A positioned diagnostic if the diagram is too large.
 */
export function checkCount(count: number, limit: number, what: string, range: Span) {
  if (count <= limit) return
  fail('E_LIMIT', range, 'A diagram can have up to ' + limit + ' ' + what + '.', 'Split the diagram.')
}

/**
 * Reads text that Mermaid has already expanded into HTML entities.
 * @throws A positioned diagnostic for unsupported or overlong text.
 */
export function readText(text: string, range: Range, locate: Locate, limit = shortLabel) {
  return readLines({ text, markdown: false, range }, limit, locate)
}

/**
 * Reads the original text of a label at its source offsets, before Mermaid expands any entities.
 * @throws A positioned diagnostic for unsupported or overlong text.
 */
export function writtenText(source: string, range: Range, locate: Locate) {
  return readText(ampEntities(source.slice(range.start, range.end)), range, locate)
}

/** Finds the words after the colon of an ID or transition, without the surrounding blanks. */
export function afterColon(source: string, after: number, end: number) {
  const written = source.slice(source.indexOf(':', after) + 1, end)
  const start = end - written.trimStart().length
  return { start, end: start + written.trim().length }
}

/**
 * Lists direct members and leaves a group its direction only if no link crosses the outline.
 * @throws A positioned diagnostic for an empty group or a fifth level.
 */
export function resolveMembership({ groups, nodes, edges }: Graph) {
  for (const group of groups) group.nodes = nodes.filter((n) => n.group === group.id).map((n) => n.id)
  for (const group of groups) {
    const { id, idRange } = group
    checkCount(groupsAround(groups, id).length + 1, groupLevels, 'levels of groups', idRange)
    if (!group.direction) continue
    const within = (end: string) => groupsAround(groups, end).includes(id)
    if (edges.some(({ from, to }) => from !== id && to !== id && within(from) !== within(to)))
      delete group.direction
  }
  const members = new Set(nodes.filter((node) => !('attached' in node)).map((node) => node.id))
  for (const { id, idRange } of groups.toReversed())
    if (!partsWithin(groups, id).some((part) => members.has(part)))
      fail('E_UNSUPPORTED', idRange, 'Relay can’t draw an empty group.', 'Put a part in it or remove it.')
}

interface Warning {
  code: string
  message: string
  range: Range
  repair?: string
}

/** What Relay leaves out for good, where Mermaid's own advice wouldn't help. */
const leftOut = new Map([['CALLBACK_IGNORED', 'click callbacks'], ['SCALE_IGNORED', 'scale']])

/** Combines Mermaid's warnings of each kind into one notice at its first occurrence. */
export function notices(warnings: Warning[], locate: Locate) {
  const kinds = new Map<string, Notice>()
  for (const { code, message, range, repair } of warnings.toSorted((a, b) => a.range.start - b.range.start)) {
    const earlier = kinds.get(code)
    const at = locate(range)
    const what = leftOut.get(code)
    if (earlier) earlier.places.push(at)
    else kinds.set(code, {
      code: 'W_IGNORED', places: [at], message: thenLines(what ? 'Relay ignores ' + what + '.' : message),
      repair: what ? 'Remove it, or keep it for Mermaid.' : repair ?? 'Correct this statement or remove it.',
    })
  }
  return [...kinds.values()]
}

/**
 * Starts an ER or class graph with the ranges that separate its statements from Relay commands.
 * @throws A positioned diagnostic for invalid front matter.
 */
export function tableGraph(
  source: string, locate: Locate, nodes: { type: string; range: Range }[],
  direction: Graph['direction'], ends?: Map<number, number>,
) {
  return {
    ...readPreamble(source, locate), direction,
    ...(!nodes.some((node) => node.type === 'Direction') && { anyDirection: true as const }),
    headerRange: locate(nodes[0].range),
    statements: nodes.map(({ type, range }) => ({
      range: locate(range), end: type === 'Subgraph' ? ends!.get(range.end)! : range.end,
    })),
    nodes: [], edges: [], groups: [], mentions: [], styles: noStyles(),
  }
}

/** Warns about crowded tables or classes, counting only the parts with room for rows. */
export function tableWarnings(
  graph: Graph, warnings: Warning[], locate: Locate, what: 'tables' | 'classes', count: number,
) {
  graph.warnings.push(...notices(warnings, locate))
  if (count >= 16)
    graph.warnings.push({
      code: 'W_CROWDED', places: [graph.headerRange], message: () => 'This diagram has ' + count + ' ' + what + '.',
      repair: 'Move some ' + what + ' into another diagram.',
    })
  graph.warnings = inOrder(graph.warnings)
}

/** The part of a statement between two offsets, without the blanks at either end. */
export function trimmed(source: string, start: number, end: number) {
  const written = source.slice(start, end)
  const first = end - written.trimStart().length
  return { start: first, end: first + written.trim().length }
}

/** Each ID in an after or until field, including repeated uses of one ID. */
export function references(source: string, range: Span, locate: Locate) {
  const words = source.slice(range.start, range.end).matchAll(/\S+/g)
  return [...words].slice(1).map(({ 0: id, index }) => {
    const start = range.start + index
    return { id, range: locate({ start, end: start + id.length }) }
  })
}

/**
 * Gives the scheduler the exact fields in the source. Count back from the end because Mermaid drops
 * duplicate tags, so the number of tags in the model needn't match the number of commas.
 * @throws A positioned diagnostic at a fourth field.
 */
export function taskPlaces({ model, document, locate }: GanttTree): Places {
  const { tasks } = model
  // A setting such as %%{init: …}%% on the line can have commas of its own.
  const source = codeOf(model.source)
  const fields = tasks.map(({ dataRange: { start, end }, fields }) => {
    const written = source.slice(start, end)
    const spans = [...written.matchAll(/(?:^:|,)([^,]*)/g)].slice(-fields.length).map((match) => {
      const last = start + match.index + match[0].length
      return locate(trimmed(source, last - match[1].length, last))
    })
    if (spans.length > 3)
      fail('E_SYNTAX', spans[3], 'A task has an ID, a start and an end.', 'Remove this.')
    return spans
  })
  const format = document.children.findLast((node) => node.type === 'Setting' && node.setting === 'dateFormat')
  const data = (task: number) => locate(tasks[task].dataRange)
  const field: Places['field'] = (task, part) => fields[task].at(part === 'start' ? -2 : -1) ?? data(task)
  return {
    id: (task) => fields[task].length === 3 ? fields[task][0] : data(task),
    field, data,
    word(task, part, id) {
      const at = field(task, part)
      return references(source, at, locate).find((word) => word.id === id)?.range ?? at
    },
    format: locate(format
      ? trimmed(source, format.range.start + 'dateFormat'.length, format.range.end)
      : document.children[0].range),
  }
}

/** Gives one suggestion at the first long name or message, counting each visible label once. */
export function warnLong(
  warnings: Notice[],
  labels: { label: string; labelRange?: Span; range: Span }[],
  kind: 'part name' | 'message',
) {
  const places = labels.filter(({ label }) => [...label].length > shortLabel)
    .map(({ labelRange, range }) => labelRange ?? range)
    .sort((a, b) => a.start - b.start)
  if (!places.length) return
  const subject = places.length + ' ' + kind + (places.length === 1 ? ' is' : 's are')
  warnings.push({
    code: 'W_LONG', places, message: () => subject + ' longer than ' + shortLabel + ' characters.',
    repair: 'Move detail into a subtitle or the text around the diagram.',
  })
}
