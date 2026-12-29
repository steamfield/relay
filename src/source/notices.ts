/** Warnings that name lines, kept as places until those places are known in the Markdown. */
import type { Diagnostic, Span } from '../contract.js'
import { joined } from '../sentences.js'
import { issue } from './diagnostic.mjs'

/** One warning for every place in a graph with the same problem. */
export interface Notice {
  code: 'W_IGNORED' | 'W_CROWDED' | 'W_DATE' | 'W_LONG' | 'W_HIDDEN'
  /** Where it happens, first place first. */
  places: Span[]
  /** Writes the message with the lines it happens on, each listed once. */
  message(lines: number[]): string
  repair: string
}

/** Ends a sentence with its lines, as in "Relay leaves out the icons on lines 2, 4." */
export const onLines = (words: string, conjunction?: 'and') => (lines: number[]) => {
  const list = conjunction ? joined(lines.map(String), conjunction) : lines.join(', ')
  return words + ' on ' + (lines.length === 1 ? 'line ' : 'lines ') + list + '.'
}

/** Lists the lines after a sentence when there is more than one. */
export const thenLines = (sentence: string) => (lines: number[]) =>
  sentence + (lines.length > 1 ? ' Lines ' + lines.join(', ') + '.' : '')

/** Sorts notices by their first place. */
export const inOrder = (notices: Iterable<Notice>) =>
  [...notices].sort((a, b) => a.places[0].start - b.places[0].start)

/** Moves every place of a notice into the Markdown, then writes the warning at the first one. */
export function placedWarning(
  { code, places, message, repair }: Notice,
  locate: (span: Span) => Span,
): Diagnostic {
  const located = places.map(locate)
  const lines = [...new Set(located.map(({ line }) => line))]
  return { ...issue(code, message(lines), repair, located[0]), severity: 'warning' }
}
