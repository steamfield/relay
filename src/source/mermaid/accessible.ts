/** Reads what an author wrote for screen readers, the same way in every type of diagram. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import { oneLine, type View } from '../../contract.js'
import { codeOf, type Locate, type Range } from './parse.js'
import { readText } from './reading.js'

/** `accTitle: text`, `accDescr: text` or `accDescr { text }`. The three parsers agree on this much. */
export interface AccStatement {
  type: 'AccTitle' | 'AccDescr'
  range: Range
}

/**
 * Adds a title or a description to what is known about a diagram, as one paragraph however the author broke it.
 * An empty one changes nothing, and a comment between its lines isn't part of it.
 *
 * @throws An error with a diagnostic if the text is over 80 characters, or 300 for a description.
 */
export function addAccessible(
  graph: Pick<View, 'accessible'>,
  { type, range }: AccStatement,
  source: string,
  locate: Locate,
): void {
  const [key, limit] = type === 'AccTitle' ? (['title', 80] as const) : (['description', 300] as const)
  const written = codeOf(source).slice(range.start, range.end)
  const match = /^\w+\s*(?::([\s\S]*)|\{([\s\S]*)\}\s*)$/d.exec(written)
  const inside = match?.indices![1] ?? match?.indices![2]
  if (!inside) return
  const words = written.slice(...inside)
  const start = range.start + inside[1] - words.trimStart().length
  const at = { start, end: start + words.trim().length }
  const paragraph = oneLine(readText(ampEntities(words.replace(/\s+/g, ' ')), at, locate, limit).text)
  if (paragraph) graph.accessible = { ...graph.accessible, [key]: paragraph }
}
