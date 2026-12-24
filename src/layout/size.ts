/** Tells how much work a graph is to place, and keeps the largest ones within reach. */
import type { View } from '../contract.js'
import { partsWithin } from '../groups.js'
import { storyGraph } from '../payload/limits.js'
import { ranksThroughCircles } from './ranks.js'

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

/**
 * How many ranks the links of a graph can pass in all before the engine takes too long to place its parts exactly.
 * With several parts in a rank a graph is placed up to eight times, and with one only once or twice.
 */
const mostRanksPassed = { several: 230, one: 350 }
/** What a link takes without text, and what the text of all links adds for each part, measured on flowcharts. */
const [linkCost, textCost] = [0.6, 1.3]

/** The most ranks that links can pass along the longest chain, where each part has a rank whatever the bound. */
const mostChainPassed = 600
/** With more than this, one arrangement takes over a second even the quick way. */
const mostToCompare = 2500

/** How far apart the ends of all links are together, when the parts have these places. */
function distance({ groups, edges }: View, places: Map<string, number>): number {
  const placeOf = (id: string) => places.get(id) ?? places.get(partsWithin(groups, id)[0])!
  return edges.reduce((sum, { from, to }) => sum + Math.abs(placeOf(from) - placeOf(to)), 0)
}

/** The links with words that take a place. The ones between tables always have some. */
const linksWithText = ({ type, edges }: View) => (type ? edges : edges.filter(({ label }) => label))

/** Estimates how many ranks the links pass in all, from the order of the parts. A text takes a place like a part. */
function ranksPassed(view: View, bound: number): number {
  const { nodes, groups } = view
  const grouped = groups.flatMap((group) => group.nodes)
  const order = new Map([...new Set([...grouped, ...nodes.map(({ id }) => id)])].map((id, i) => [id, i]))
  const passed = distance(view, order)
  return (passed * (linkCost + (textCost * linksWithText(view).length) / nodes.length)) / bound
}

/** Counts the ranks that links and their texts pass at least, in whatever order the parts are declared. */
function chainPassed(view: View): number {
  const rows = ranksThroughCircles(view)
  const places = new Map(rows.flatMap((row, i) => row.map(({ id }) => [id, i] as const)))
  return distance(view, places) + distance({ ...view, edges: linksWithText(view) }, places)
}

/** Tells whether a graph takes the engine too long to place exactly with this many parts in a rank. */
export const isSlow = (view: View, bound: number): boolean =>
  ranksPassed(view, bound) > mostRanksPassed[bound > 1 ? 'several' : 'one'] || chainPassed(view) > mostChainPassed

/** Tells whether to keep the first arrangement that draws, because looking for a narrower one takes seconds. */
export const isTooSlowToCompare = (view: View): boolean => chainPassed(view) > mostToCompare

/** How many orders the engine tries for few crossings when it places parts the quick way. Seven is its own default. */
export const quickSearch = (view: View): number => (isLarge(view) ? 7 : 20)

/** Labels take layers of their own, so a wide fan of them needs the quicker plans even on a small graph. */
export function hasWideLabeledFan(view: View): boolean {
  return largestFan({ ...view, edges: view.edges.filter((edge) => edge.label) }) > mostFanRanks
}
