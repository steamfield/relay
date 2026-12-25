/** Says how much room words take in the widest system font a reader has. */
import { rowWidth, wrapRow } from '../../layout/type.mjs'

/** How wide one line is at a size in pixels. A weight of 500 or more is measured as bold. */
export function wordsWidth(line: string, size: number, weight = 400): number {
  return rowWidth(line, weight >= 500) * size / 13
}

/**
 * Splits words into lines no wider than this. It keeps the author's line breaks, and breaks a word that is wider
 * than the line between its graphemes.
 */
export function wrapped(text: string, most: number, size: number, weight = 400): string[] {
  const width = Math.floor(most * 13 / size)
  return text.split('\n').flatMap(line => line.trim() ? wrapRow(line, width, weight >= 500) : [''])
}
