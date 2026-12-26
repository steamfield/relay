/** Chooses which arrangements of a flowchart to try, the best one first. */
import type { Part, View } from '../contract.js'
import { shortLabel } from '../limits.js'
import { isSlow, isStretched, rankBound } from './size.js'

/** One way to arrange a flowchart. What is left out is off, or keeps its usual value. */
export interface Plan {
  /** The drawing reads across. */
  across?: boolean
  /** Parts are as narrow as their text allows, and closer together. */
  compact?: boolean
  /** Closer still, for a phone. */
  tight?: boolean
  /** Names take some of the padding of their parts too. */
  snug?: boolean
  /** Words can break. Left out, they can where a plan is compact and not tight. */
  split?: boolean
  /** The widest a part gets, unless what it holds needs more. */
  cap?: number
  /** The engine keeps to `bound` parts in a rank. */
  layered?: boolean
  bound?: number
  /** The engine places the parts the quick way, with more turns in the links. */
  quick?: boolean
  /** The engine gets the links from the last to the first. */
  reverse?: boolean
  /** The engine gets the heavy links first. */
  weighted?: boolean
  /** Leave the left of each group free for its heading. */
  reserve?: boolean
  /** Links in groups get the room that their ends need. */
  roomy?: boolean
  /** Link text gets the room of a whole line. */
  textRoom?: boolean
  /** Where along an upright link its text can go, as shares of its length. */
  places?: number[]
  /** The result doesn't count when it's wider than the page. */
  mustFit?: boolean
}

/** Where along an upright link its text can go in a large graph, the middle first. */
const manyPlaces = [1 / 2, ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)]

/**
 * A large graph can't try many arrangements, so each one leaves room for whole lines of text and for the
 * ends of links in groups.
 */
const crowded: Plan = { roomy: true, textRoom: true, places: manyPlaces }

/** Tells whether to skip the slowest plans. A phone draws longer links as ordinary ones. */
export const tooLong = (view: View, width: number): boolean => width >= 500 && isStretched(view)

/**
 * The plans for a flowchart at one width.
 *
 * @param rows - Its parts in rows, or null when links go around in a circle.
 * @param dense - It has too many parts for anything but the closest arrangements.
 * @param large - Only try the quicker ones of those.
 */
export function plans(view: View, rows: Part[][] | null, width: number, dense: boolean, large: boolean): Plan[] {
  if (dense) {
    const bound = rankBound(view)
    const quick = isSlow(view, bound)
    const wide: Plan = { layered: true, compact: true, bound, quick, reverse: true, ...(large && crowded) }
    // One part in a rank would take seconds. Then a phone gets the same choices as a wide page.
    const isTooSlow = !large && isSlow(view, 1)
    const choices: Plan[] = width >= 800 || isTooSlow ? [wide, { ...wide, reverse: false }] : []
    const isDone = large || tooLong(view, width)
    if (!isDone && isTooSlow) {
      choices.push({ ...wide, quick: true })
      // Several pages long, so it's only better than a drawing that scrolls sideways when it fits.
      if (width >= 800) choices.push({ ...wide, bound: 1, quick: true, mustFit: true })
    } else if (!isDone) {
      const medium = { layered: true, compact: true, bound: 1 }
      // Putting the heavy links first changes nothing when all are alike.
      if (view.edges.some(({ heavy }) => heavy)) choices.push({ ...medium, weighted: true })
      choices.push(medium)
    }
    // Only a group has a heading to reserve space for.
    if (view.groups.length) choices.push({ ...wide, reserve: true })
    return choices.length ? choices : [wide]
  }
  // Without messages to place, a phone can keep the authored direction or put branches side by side.
  if (width < 500 && !view.story) {
    const long = view.nodes.some(({ label }) => [...label].length > shortLabel)
    const sideways = { across: true, compact: true, tight: true, cap: 110 }
    const down = { compact: true, tight: true, cap: Math.floor((width - 42) / 2) }
    return [
      ...(long ? [{ compact: true, cap: width - 24 }] : []),
      ...(['LR', 'RL'].includes(view.direction) ? [sideways, { ...sideways, snug: true }] : []),
      down,
      { ...down, cap: 100 },
      { ...down, layered: true, bound: 2 },
      // Splitting a word is better than giving up the branches or overflowing.
      { ...down, layered: true, bound: 2, split: true },
      ...roomy(view, rows, width),
    ]
  }
  return roomy(view, rows, width)
}

/** Plans that leave room for story messages between the parts. */
function roomy(view: View, rows: Part[][] | null, width: number): Plan[] {
  if (
    width < 500 &&
    rows &&
    (view.groups.length ||
      view.nodes.some((n) => n.rows.length || n.shape === 'diamond') ||
      (rows.some((row) => row.length > 2) && !view.nodes.some((n) => n.inside)))
  )
    return []
  if (['LR', 'RL'].includes(view.direction) && width >= 500)
    return [
      { across: true },
      { across: true, compact: true, cap: 164 },
      // Before the drawing has to turn, give the links in its groups the room an arrow needs.
      ...(view.groups.length ? [{ across: true, compact: true, cap: 164, roomy: true }] : []),
      { compact: true },
    ]
  if (width < 500 && rows?.some((r) => r.length > 1)) {
    const cap = Math.floor((width - 42) / 2)
    return [
      { compact: true, cap },
      { compact: true, cap: Math.max(116, cap - 7), layered: true, bound: 1 },
    ]
  }
  return [{}, { compact: true }, { compact: true, layered: true, bound: 2 }]
}

/** Plans for a crowded graph whose groups left no room for the ends of its links. */
export const roomier = (view: View): Plan[] => [
  { layered: true, compact: true, bound: 4, roomy: true },
  isSlow(view, 1)
    ? { layered: true, compact: true, bound: 4, quick: true, roomy: true }
    : { layered: true, compact: true, bound: 1, weighted: true, roomy: true },
]
