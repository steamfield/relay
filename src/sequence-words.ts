/** The words Relay adds to a sequence, the same ones for measuring, drawing, checking and describing it. */
import { endsOf, oneLine, type View } from './contract.js'

/**
 * Names the participant at the right end of a message, for a drawing that can scroll it out of sight.
 * An arrow drawn backwards, `A/|-F`, comes from the right end although `A` is written first.
 */
export function farWords(view: Pick<View, 'nodes'>, edge: View['edges'][number]): string {
  const from = view.nodes.findIndex((node) => node.id === edge.from)
  const to = view.nodes.findIndex((node) => node.id === edge.to)
  const ends = endsOf(edge)
  const backwards = ends.from !== 'none' && ends.to === 'none'
  const arrives = from < to !== backwards
  return (arrives ? 'to ' : 'from ') + oneLine(view.nodes[Math.max(from, to)].label)
}
