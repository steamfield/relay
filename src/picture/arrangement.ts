/** What a type says about how to draw it. Only types, so that each type's arrangements stand alone. */
import type { Picture } from '../contract.js'

/** A phone gets an arrangement of its own. An article as narrow as a phone keeps the one its author chose. */
export type PictureMode = 'wide' | 'phone'

/** One way to draw a picture. What it sets wins over the author's options. */
export interface Arrangement {
  /** Options an author has too, by their names in `kinds.ts`. */
  options?: Picture['options']
  /** Mermaid's theme variables for the sizes of text and of what is around it. */
  sizes?: Readonly<Record<string, number>>
  /** More of the type's own part of Mermaid's config, which no author can set. Maps in it are merged. */
  config?: Readonly<Record<string, unknown>>
  /** What Mermaid draws, when that isn't `picture.source`, such as the same with another direction. */
  source?: string
  /**
   * Improves what Mermaid drew. It gets Mermaid's own SVG, with its class names and a marker for each color, and has
   * to return SVG of the same kind: `marked` reads it next, and the drawing's size comes from its view box.
   *
   * @throws If the SVG isn't as it expects, which is reported as a drawing that failed.
   */
  adjust?(svg: string): string
  /**
   * Improves the marked drawing, where only what Relay allows is left and every color is the name of a role. It has
   * to return a marked drawing.
   *
   * @throws If the drawing isn't as it expects, like `adjust`.
   */
  refine?(svg: string): string
}

/**
 * Lists the ways to draw a picture, one to four of them. The first whose text can be read in the column is used, and
 * otherwise the last, which scrolls.
 *
 * @param width - The column's, in pixels.
 */
export type Arrange = (picture: Picture, mode: PictureMode, width: number) => readonly Arrangement[]
