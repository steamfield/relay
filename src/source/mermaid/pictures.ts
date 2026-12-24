/** Reads the types Mermaid draws into a view with one part, which nobody wrote. */
import type { Picture } from '../../contract.js'
import type { Graph } from './flowchart.js'

/** A picture before Relay commands. Its one node is called `picture` and has the header's range. */
export interface PictureGraph extends Graph {
  type: 'picture'
  picture: Picture
}

/**
 * Reads a pie chart. The other types come in the next phase.
 *
 * @throws An error with a `diagnostic` at the exact token.
 */
export function readPicture(source: string): PictureGraph {
  throw new Error('not implemented')
}
