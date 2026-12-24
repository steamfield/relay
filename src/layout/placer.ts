/** Runs the layout engine, once for each graph it is given. */
import type { ElkNode } from 'elkjs/lib/elk-api.js'
import ELK from 'elkjs/lib/elk.bundled.js'
import { LayoutError } from './error.js'

const elk = new ELK.default()

/** Has the engine place a graph. */
export type Placer = (graph: ElkNode) => Promise<ElkNode>

/**
 * Makes a placer for the drawings of one view. Drawings for different widths often ask for the same graph, which
 * can take seconds, so it keeps what it placed.
 */
export function createPlacer(): Placer {
  const placed = new Map<string, Promise<ElkNode>>()
  /** @throws {LayoutError} When the engine cannot resolve all requested connections. */
  return async function place(graph) {
    const input = JSON.stringify(graph)
    if (!placed.has(input)) placed.set(input, elk.layout(graph))
    try {
      // Each drawing writes in what it gets.
      return structuredClone(await placed.get(input)!)
    } catch (cause) {
      throw new LayoutError('The graph could not be placed.', 'Try fewer branches or a wider slot.', { cause })
    }
  }
}
