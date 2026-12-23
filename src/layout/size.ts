/** Tells how much work a graph is to place, and keeps the largest ones within reach. */
import type { View } from '../contract.js'
import { storyGraph } from '../payload/limits.js'

/**
 * The most extra layers that all longer links of a graph can ask for together. Several links side by side
 * through many layers take minutes to place.
 */
const mostExtraLayers = { large: 10, small: 20 }
/** A fan takes at most this many ranks. Every link to the last rank passes all the others. */
const mostFanRanks = 8
/** How many parts of a large graph go side by side. */
const usualRank = 4

/** Tells whether a graph has more parts or links than one with a story can, so only the quicker plans are tried. */
export function isLarge({ nodes, edges }: View): boolean {
  return nodes.length > storyGraph.parts || edges.length > storyGraph.links
}

function extraLayers({ edges, spacers = [] }: View): number {
  return [...edges, ...spacers].reduce((sum, { length = 1 }) => sum + length - 1, 0)
}

/** Tells whether longer links make a graph too slow to place with one part in a rank. */
export const isStretched = (view: View): boolean => extraLayers(view) > mostExtraLayers.large

/** Gives every link the ordinary length, if the longer ones would take too long to place. */
export function withinReach(view: View): View {
  if (extraLayers(view) <= mostExtraLayers[isLarge(view) ? 'large' : 'small']) return view
  return {
    ...view,
    edges: view.edges.map(({ length, ...edge }) => edge),
    ...(view.spacers && { spacers: view.spacers.map((spacer) => ({ ...spacer, length: 1 as const })) }),
  }
}

function largestFan({ nodes, groups, edges }: View): number {
  const fans = [...nodes, ...groups].flatMap(({ id }) => [
    new Set(edges.filter(({ from }) => from === id).map(({ to }) => to)).size,
    new Set(edges.filter(({ to }) => to === id).map(({ from }) => from)).size,
  ])
  return Math.max(...fans)
}

/** How many parts go in one rank, so that the largest fan in the graph doesn't take too many ranks. */
export function rankBound(view: View): number {
  return Math.max(usualRank, Math.ceil(largestFan(view) / mostFanRanks))
}

/** Labels take layers of their own, so a wide fan of them needs the quicker plans even on a small graph. */
export function hasWideLabeledFan(view: View): boolean {
  return largestFan({ ...view, edges: view.edges.filter((edge) => edge.label) }) > mostFanRanks
}
