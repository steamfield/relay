/** Names, limits, group directions and warnings shared by readers of Mermaid's model. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import { oneLine, type Span, type View } from '../../contract.js'
import { groupsAround, partsWithin } from '../../groups.js'
import { groupLevels } from '../../payload/limits.js'
import { thenLines, type Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import type { Graph } from './flowchart.js'
import { readLines } from './labels.js'
import type { Locate, Range } from './parse.js'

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
export function readText(text: string, range: Range, locate: Locate, limit = 80) {
  const written = text.replace(/\r?\n|\\n/gi, '<br>')
  return readLines({ text: written, markdown: false, range }, limit, locate)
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
 * Collects a title or description as one paragraph for screen readers.
 * @throws A positioned diagnostic if the text exceeds the limit.
 */
export function accessibleText(
  key: 'title' | 'description', source: string, range: Range, locate: Locate,
): View['accessible'] {
  const limit = key === 'title' ? 80 : 300
  const written = source.slice(range.start, range.end)
  const text = written.replace(/^\w+\s*(?::|\{([\s\S]*)\}$)/, '$1').replace(/\s+/g, ' ')
  const paragraph = oneLine(readText(ampEntities(text), range, locate, limit).text)
  if (paragraph) return { [key]: paragraph }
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
  for (const { id, idRange } of groups.toReversed())
    if (!partsWithin(groups, id).length)
      fail('E_UNSUPPORTED', idRange, 'Relay can’t draw an empty group.', 'Put a part in it or remove it.')
}

interface Warning {
  code: string
  message: string
  range: Range
  repair?: string
}

/** Combines Mermaid's warnings of each kind into one notice at its first occurrence. */
export function notices(warnings: Warning[], locate: Locate) {
  const kinds = new Map<string, Notice>()
  for (const { code, message, range, repair } of warnings.toSorted((a, b) => a.range.start - b.range.start)) {
    const earlier = kinds.get(code)
    const at = locate(range)
    if (earlier) earlier.places.push(at)
    else kinds.set(code, {
      code: 'W_IGNORED', places: [at], message: thenLines(message),
      repair: repair ?? 'Correct this statement or remove it.',
    })
  }
  return [...kinds.values()]
}
