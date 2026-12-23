/** Finds a place for the "Changes" tag of each part, and keeps it there. */
import type { Point } from '../contract.js'
import type { Visit } from './gantt-visit.js'

/** The edges of something on the page, as `getBoundingClientRect` gives them. */
export type Edges = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** What a tag has to stay clear of. */
export interface Around {
  /** Every word in the drawing, and the tags already placed. */
  words: Edges[]
  /** Every arrowhead. */
  ends: Edges[]
  /** The other parts. A tag reaches over one only when nothing else is free. */
  others: Edges[]
  /** How far a tag can go: the drawing, and 14 px more above it and at its sides. */
  bounds: Edges
}

/** Finds the top left corner of a tag for a part. */
export function place(part: Edges, size: { w: number; h: number }, around: Around): Point {
  throw new Error('not implemented')
}

/** Puts a tag on every part of the open view that the task changes, and returns what takes them off. */
export function tags(visit: Visit): () => void {
  // Lane 3c.
  return () => {}
}
