/** What every drawing of a picture shares: what it's drawn for and what it gives back. Only types. */
import type { Picture } from '../../contract.js'

/** A phone gets an arrangement of its own. An article as narrow as a phone keeps the one its author chose. */
export type PictureMode = 'wide' | 'phone'

/** The column a picture is drawn for. `width` is in pixels. */
export interface Column {
  width: number
  mode: PictureMode
}

/** A drawing at the size it's shown at. It's wider than its column when it can't be read any smaller, and scrolls. */
export interface PictureDrawing {
  /** A marked drawing, in the one form `parseMarked` reads. Its view box starts at 0 and has this size. */
  svg: string
  width: number
  height: number
}

/** Draws one type. The same picture and column always give the same bytes. */
export type DrawPicture = (picture: Picture, column: Column) => PictureDrawing
