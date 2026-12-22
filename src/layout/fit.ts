/** Decides whether a drawing kept the direction its author asked for, and what that would have taken. */
import type { View } from '../contract.js'

/** A part that alone sets its column's width, and how far shortening its text would narrow the drawing. */
export interface Saving {
  id: string
  saves: number
}

/** How a drawing sits in the column it was composed for. Widths are CSS pixels. */
export type Fit =
  | { kind: 'fits' }
  /** Reads down although its source says LR or RL. `needs` is absent when no other way could be drawn at all. */
  | { kind: 'turned'; needs?: number; savings: Saving[] }
  /** Has too many parts for a left-to-right attempt. */
  | { kind: 'crowded' }
  /** Wider than its column, whatever its direction. */
  | { kind: 'wide'; width: number }

/** The narrowest left-to-right attempt that was still too wide. `natural` is a part's width unwrapped. */
export interface Attempt {
  width: number
  parts: { id: string; x: number; w: number; natural: number }[]
}

/** About as narrow as a part with an ordinary name gets. */
const NARROW = 116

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
function savingsIn(attempt: Attempt): Saving[] {
  return columnsOf(attempt)
    .map((column) => {
      const [widest, next] = column.toSorted((a, b) => b.natural - a.natural)
      const least = Math.max(NARROW, next?.natural ?? 0)
      return { id: widest.id, saves: Math.floor(widest.w - least), wraps: widest.natural > widest.w }
    })
    .filter(({ saves }) => saves > 0)
    .toSorted((a, b) => Number(a.wraps) - Number(b.wraps) || b.saves - a.saves)
    .map(({ id, saves }) => ({ id, saves }))
}

/**
 * Compares the drawing that was kept with what its source asked for.
 *
 * @param across The kept drawing reads left to right or right to left.
 * @param dense The graph was large enough to be laid out for density alone.
 */
export function fitOf({
  direction,
  across,
  dense,
  width,
  drawn,
  sideways,
}: {
  direction: View['direction']
  across: boolean
  dense: boolean
  width: number
  drawn: number
  sideways?: Attempt
}): Fit {
  if (drawn > width) return { kind: 'wide', width: Math.ceil(drawn) }
  if (across || !['LR', 'RL'].includes(direction)) return { kind: 'fits' }
  if (dense) return { kind: 'crowded' }
  if (!sideways) return { kind: 'turned', savings: [] }
  return { kind: 'turned', needs: Math.ceil(sideways.width), savings: savingsIn(sideways) }
}
