/** Writes the elements of a marked drawing: escaped words, short numbers and the names of roles. */
import { pictureFont, type MarkedName } from '../svg.js'
import type { PictureDrawing } from './contract.js'

/** A coordinate in a marked path or transform. */
export const short = (n: number) => Math.round(n * 100) / 100

/** A role such as `fill1` or `stroke`, without the `@`. */
export type Role = string

/** Attributes by the names `parseMarked` allows. Numbers are rounded to two digits. `fill` and `stroke` are roles or `none`. */
export type Attributes = Readonly<Record<string, string | number | undefined>>

/** Writes one element around what's in it, which is markup already. */
export function element(name: MarkedName, attributes: Attributes, inside = ''): string {
  let tag = '<' + name
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined) continue
    const paint = (key === 'fill' || key === 'stroke') && value !== 'none'
    tag += ` ${key}="${paint ? '@' : ''}${typeof value === 'number' ? short(value) : value}"`
  }
  return tag + (inside ? '>' + inside + '</' + name + '>' : '/>')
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
  const { size = 13, weight = 400, anchor = 'start', color, turn } = look
  const transform = turn ? `rotate(${short(turn)},${short(x)},${short(y)})` : undefined
  return lines.map((line, i) => {
    const text = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
    return element('text', {
      x, y: y + i * 1.3 * size, fill: color, 'font-size': size, 'font-weight': weight,
      'text-anchor': anchor, 'xml:space': 'preserve', transform,
    }, text)
  }).join('')
}

/** Puts a body in a root of this size, rounded up to whole pixels. */
export function drawingOf(width: number, height: number, body: string): PictureDrawing {
  width = Math.ceil(width)
  height = Math.ceil(height)
  const root = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="${pictureFont}">`
  return { width, height, svg: root + body + '</svg>' }
}
