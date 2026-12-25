/** Says how much room words take in the widest system font a reader has. */

/** How wide one line is at a size in pixels. A weight of 500 or more is measured as bold. */
export function wordsWidth(line: string, size: number, weight = 400): number {
  throw new Error('not implemented: wordsWidth ' + line + size + weight)
}

/**
 * Splits words into lines no wider than this. It keeps the author's line breaks, and breaks a word that is wider
 * than the line between its graphemes.
 */
export function wrapped(text: string, most: number, size: number, weight = 400): string[] {
  throw new Error('not implemented: wrapped ' + text + most + size + weight)
}
