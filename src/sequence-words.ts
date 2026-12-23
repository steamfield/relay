/** The words Relay adds to a sequence, the same ones for measuring, drawing, checking and describing it. */
import { endsOf, oneLine, type BlockKind, type State, type View } from './contract.js'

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

const words = { opt: 'Optional', loop: 'Repeats', break: 'May stop here' }

/**
 * Says what a branch is in plain words. The author's own text follows it unchanged, in the same line.
 *
 * @param index - Which branch of the block it is, from 0.
 * @param text - What the author wrote after the keyword. Empty when there is nothing.
 */
export function branchWords(kind: BlockKind, index: number, count: number, text: string): string {
  if (kind === 'alt') {
    if (text) return index ? 'Or ' : 'Either '
    return index && index === count - 1 ? 'Otherwise' : 'Choice ' + (index + 1)
  }
  let lead: string
  if (kind === 'par') lead = 'Together, ' + (index + 1) + ' of ' + count
  else if (kind === 'critical') lead = index ? 'If this happens' : 'Must happen'
  else lead = words[kind]
  return text ? lead + ' · ' : lead
}

/** What a line says where its participant is destroyed. */
export function endWords(name: string): string {
  return oneLine(name) + ' ends'
}

/** What the heading of a branch ends with while a story plays another one. */
export const notTaken = ' · not this time'

/**
 * Says what state a participant is in, on its line.
 *
 * @param name - The participant, for a label that can't sit on its own line. "Customer waiting" and not "Waiting".
 */
export function stateWords(state: State, detail: string, name?: string): string {
  const lead = name ? oneLine(name) + ' ' + state : state[0].toUpperCase() + state.slice(1)
  return detail ? lead + ' · ' + detail : lead
}

/** What to call a box that its author gave no name, in the text version. */
export const unnamedGroup = 'Unnamed group'
