/** The types of a view whose text is measured, and of the areas that layout keeps apart. */
import type { Edge, Point, View } from '../contract.js'

/** A part, a group, a heading or one straight piece of a link. */
export interface Area extends Point {
  w: number
  h: number
}

/** Text in lines. `rise` is how much taller it is than one line. */
export interface TextSize {
  lines: string[]
  w: number
  rise: number
}

/** A link with its text measured. `text` is empty without one, and `words` are at its ends. */
export type MeasuredEdge = Edge & {
  /** `lines` is left out where only the room it takes matters. */
  text?: '' | (Omit<TextSize, 'lines'> & Partial<Pick<TextSize, 'lines'>>)
  words?: { from?: TextSize; to?: TextSize }
}
/** A view whose link text is measured. */
export type MeasuredView = Omit<View, 'edges'> & { edges: MeasuredEdge[] }
