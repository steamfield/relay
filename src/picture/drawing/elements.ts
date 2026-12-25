/** Writes the elements of a marked drawing: escaped words, short numbers and the names of roles. */
import type { MarkedName } from '../svg.js'
import type { PictureDrawing } from './contract.js'

/** A role such as `fill1` or `stroke`, without the `@`. */
export type Role = string

/** Attributes by the names `parseMarked` allows. Numbers are rounded to two digits. `fill` and `stroke` are roles or `none`. */
export type Attributes = Readonly<Record<string, string | number | undefined>>

/** Writes one element around what's in it, which is markup already. */
export function element(name: MarkedName, attributes: Attributes, inside = ''): string {
  throw new Error('not implemented: element ' + name + inside + Object.keys(attributes))
}

/** How words look. */
export interface WordsLook {
  color: Role
  /** 13 px without it. */
  size?: number
  /** 400 without it. */
  weight?: number
  anchor?: 'start' | 'middle' | 'end'
  /** Turned around its place, in degrees. */
  turn?: number
}

/** Writes lines of words, the first with its baseline at `y` and the next ones 1.3 times the size further down. */
export function words(lines: readonly string[], x: number, y: number, look: WordsLook): string {
  throw new Error('not implemented: words ' + lines + x + y + look.color)
}

/** Puts a body in a root of this size, rounded up to whole pixels. */
export function drawingOf(width: number, height: number, body: string): PictureDrawing {
  throw new Error('not implemented: drawingOf ' + width + height + body)
}
