/** Lays out the key under a drawing: samples with their meaning, wrapped to a width. */
import { element, words } from './elements.js'
import { wordsWidth, wrapped } from './measure.js'
import { pair } from './path.js'

/** One entry. Its sample is drawn around the middle of a box 30 px wide and 20 px high, with that box at 0, 0. */
export interface KeyEntry {
  sample: string
  words: string
}

/** Draws the entries from this place on. `height` is 0 without entries. */
export function key(entries: readonly KeyEntry[], x: number, y: number, width: number): { markup: string; height: number } {
  let left = 0
  let top = 0
  let height = 0
  let markup = ''
  for (const entry of entries) {
    const lines = wrapped(entry.words, Math.max(24, width - 36), 13)
    const span = 36 + Math.max(...lines.map(line => wordsWidth(line, 13)))
    if (left && left + span > width) {
      left = 0
      top = height + 12
    }
    markup += element('g', { transform: `translate(${pair(x + left, y + top)})` },
      entry.sample + words(lines, 36, 15, { color: 'heading' }))
    height = Math.max(height, top + 20 + (lines.length - 1) * 17)
    left += span + 24
  }
  return { markup, height }
}
