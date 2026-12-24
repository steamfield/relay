/** The one form a marked drawing can have, and the only code that reads it. */

/** The elements a marked drawing can have inside its root. */
export type MarkedName = 'g' | 'path' | 'circle' | 'rect' | 'polygon' | 'line' | 'text' | 'tspan'

/** One element. A fill and a stroke name a role without its `@`, or are `none` or `transparent`. */
export interface MarkedElement {
  name: MarkedName
  /** Checked, with the character codes read. */
  attributes: Readonly<Record<string, string>>
  /** Text is plain, with the character codes read. It's only in a `text` or a `tspan`. */
  children: readonly (MarkedElement | string)[]
}

/** A drawing that was read and checked. Layout, the payload and the renderer all work from this. */
export interface Marked {
  /** It doesn't always start at 0. */
  viewBox: { x: number; y: number; width: number; height: number }
  /** What everything inside inherits, such as the font size. */
  attributes: Readonly<Record<string, string>>
  children: readonly MarkedElement[]
}

/**
 * Reads a marked drawing.
 *
 * @param own - How many colors its author gave, so `own2` with two of them is refused.
 * @returns Nothing for a drawing with anything the form doesn't have.
 */
export function parseMarked(svg: string, own: number): Marked | undefined {
  throw new Error('not implemented')
}
