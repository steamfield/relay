/** Decides whether a drawing kept the direction its author asked for, and what that would have taken. */
import type { Geometry, View } from '../contract.js'

/** A part that alone sets its column's width, and how far shortening its text would narrow the drawing. */
export interface Saving {
  id: string
  saves: number
}

/** How a drawing sits in the column it was composed for. Widths are CSS pixels. */
export type Fit =
  | { kind: 'fits' }
  /**
   * Reads down although its source says LR or RL. The drawing keeps its direction at `needs`, unless
   * `atLeast` says that no width Relay can lay out was enough. `needs` is absent when it can't be drawn
   * across at all. `labels` is how much narrower it would be with no link labels.
   */
  | { kind: 'turned'; needs?: number; atLeast?: true; savings: Saving[]; labels: number }
  /** Has too many parts for a left-to-right attempt. */
  | { kind: 'crowded' }
  /** Wider than its column, whatever its direction. */
  | { kind: 'wide'; width: number }

/** A left-to-right attempt that was too wide for its column. */
export interface Attempt {
  width: number
  /** `natural` is a part's width with its text unwrapped, and `least` its width with no name or subtitle. */
  parts: { id: string; x: number; w: number; natural: number; least: number }[]
  /** The space between columns, and what it would be if no link had a label. */
  gap: number
  unlabeledGap: number
}

/** What laying a view out at one width found. */
export interface Arrangement {
  geometry: Geometry
  across: boolean
  /** The graph was large enough to be laid out for density alone. */
  dense: boolean
  sideways?: Attempt
}

/** About as narrow as a part with an ordinary name gets. */
const NARROW = 116

/** Below this a column is composed like a phone, and few drawings try to read across. */
const NARROWEST_ARTICLE = 500

/** The widest column the layout engine accepts. */
const WIDEST = 1120

/** Attempts widen their gaps as the column grows, so the search steps at least this far. */
const STEP = 4

/** Enough tries for the gaps to stop growing. Each one is a full layout. */
const TRIES = 8

/** Splits an attempt into its columns, which never overlap from left to right. */
function columnsOf({ parts }: Attempt) {
  const columns: Attempt['parts'][] = []
  let end = -Infinity
  for (const part of parts.toSorted((a, b) => a.x - b.x)) {
    if (part.x >= end) columns.push([])
    columns.at(-1)!.push(part)
    end = Math.max(end, part.x + part.w)
  }
  return columns
}

/**
 * Finds where shorter text would help, largest saving first. Text that already wraps comes last,
 * because the first characters taken off it only undo the wrapping.
 */
export function savingsIn(attempt: Attempt): { savings: Saving[]; labels: number } {
  const columns = columnsOf(attempt)
  const savings = columns
    .map((column) => {
      const [widest, next] = column.toSorted((a, b) => b.natural - a.natural)
      const least = Math.max(NARROW, widest.least, next?.natural ?? 0)
      return { id: widest.id, saves: Math.floor(widest.w - least), wraps: widest.natural > widest.w }
    })
    .filter(({ saves }) => saves > 0)
    .toSorted((a, b) => Number(a.wraps) - Number(b.wraps) || b.saves - a.saves)
    .map(({ id, saves }) => ({ id, saves }))
  return { savings, labels: Math.max(0, attempt.gap - attempt.unlabeledGap) * (columns.length - 1) }
}

/**
 * Says how a drawing sits in its column. For one that turned, it lays the view out again in wider
 * columns until the direction holds, so the width it names is one that works.
 *
 * @param widen Lays the same view out at another width. Nothing when it can't be drawn there.
 */
export async function fitOf(
  direction: View['direction'],
  width: number,
  drawn: Arrangement,
  widen: (width: number) => Promise<Arrangement | undefined>,
): Promise<Fit> {
  if (drawn.geometry.width > width) return { kind: 'wide', width: Math.ceil(drawn.geometry.width) }
  if (drawn.across || !['LR', 'RL'].includes(direction)) return { kind: 'fits' }
  if (drawn.dense) return { kind: 'crowded' }
  let { sideways } = drawn
  let needs = Math.max(NARROWEST_ARTICLE, width + 1, Math.ceil(sideways?.width ?? 0))
  let holds = false
  for (let tries = 0; tries < TRIES && needs <= WIDEST && !holds; tries++) {
    const wider = await widen(needs)
    holds = !!wider?.across
    if (holds) break
    sideways = wider?.sideways ?? sideways
    needs = Math.max(needs + STEP, Math.ceil(sideways?.width ?? 0))
  }
  if (holds) return { kind: 'turned', needs, ...measuredBy(sideways) }
  return { kind: 'turned', ...(sideways && { needs, atLeast: true }), ...measuredBy(sideways) }
}

const measuredBy = (sideways?: Attempt) => (sideways ? savingsIn(sideways) : { savings: [], labels: 0 })
