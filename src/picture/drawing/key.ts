/** Lays out the key under a drawing: samples with their meaning, wrapped to a width. */

/** One entry. Its sample is drawn around the middle of a box 30 px wide and 20 px high, with that box at 0, 0. */
export interface KeyEntry {
  sample: string
  words: string
}

/** Draws the entries from this place on. `height` is 0 without entries. */
export function key(entries: readonly KeyEntry[], x: number, y: number, width: number): { markup: string; height: number } {
  throw new Error('not implemented: key ' + entries + x + y + width)
}
