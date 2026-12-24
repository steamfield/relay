/** Makes room for the words of a pie, which Mermaid measures with a narrower font than some readers have. */
import { parseMarked, type Marked, type MarkedElement } from '../svg.js'
import { textWidth, withViewBox } from './mermaid-svg.js'

const percentage = /<text [^>]*font-size="([\d.]+)" x="([-\d.]+)" y="([-\d.]+)" text-anchor="middle">([\d.]+%)<\/text>/g
/** A little more than a digit takes, as a share of the size. A percent sign is wider, and a point narrower. */
const digit = 0.68

/**
 * Drops the percentage of a slice that would cover the one of a larger slice. Mermaid writes them all in the
 * middle of their slices, however thin those are. The legend and the table still say every value.
 */
function withoutOverlaps(svg: string): string {
  const kept: { x: number; y: number; w: number; h: number }[] = []
  const covered = new Set<number>()
  const found = [...svg.matchAll(percentage)].sort((a, b) => parseFloat(b[4]) - parseFloat(a[4]) || a.index - b.index)
  for (const { index, 1: size, 2: x, 3: y, 4: words } of found) {
    const box = { x: +x, y: +y, w: words.length * +size * digit, h: +size }
    if (kept.some((other) => Math.abs(other.x - box.x) < (other.w + box.w) / 2 && Math.abs(other.y - box.y) < box.h))
      covered.add(index)
    else kept.push(box)
  }
  return svg.replace(percentage, (text, ...rest) => (covered.has(rest[4]) ? '' : text))
}

const wordsOf = (piece: MarkedElement | string): string =>
  typeof piece === 'string' ? piece : piece.children.map(wordsOf).join('')

/** The lines of an entry. A piece with a place of its own starts a line, and one without goes on with the last. */
function linesOf({ attributes, children }: MarkedElement): { x: number; words: string }[] {
  const lines = attributes.x === undefined ? [] : [{ x: Number(attributes.x), words: '' }]
  for (const piece of children) {
    if (typeof piece !== 'string' && piece.attributes.x !== undefined) lines.push({ x: Number(piece.attributes.x), words: '' })
    const line = lines.at(-1)
    if (line) line.words += wordsOf(piece)
  }
  return lines
}

/** Where the longest line of the legend ends. Every entry is in a group of its own that isn't moved. */
function legendEnd({ children }: Marked): number {
  const texts = children
    .flatMap((group): MarkedElement['children'] => (group.attributes.transform ? [] : group.children))
    .filter((item) => typeof item !== 'string')
    .filter(({ name, attributes }) => name === 'text' && attributes['text-anchor'] === 'start')
  const ends = texts.flatMap((text) => {
    const size = Number(text.attributes['font-size'])
    return linesOf(text).map(({ x, words }) => x + textWidth(words, size))
  })
  return Math.max(0, ...ends)
}

/** Widens a drawing on the right until its legend fits in any system font. */
function withLegendRoom(svg: string, tree: Marked): string {
  const { x, width } = tree.viewBox
  const needed = Math.ceil(legendEnd(tree) - x)
  return needed <= width ? svg : withViewBox(svg, { width: needed })
}

/**
 * Corrects the words of a marked pie: no percentage covers another, and the legend fits.
 *
 * @param ownColors - How many colors its author gave.
 * @throws If the drawing isn't a marked one.
 */
export function withRoomForWords(svg: string, ownColors: number): string {
  const apart = withoutOverlaps(svg)
  const tree = parseMarked(apart, ownColors)
  if (!tree) throw new Error('Mermaid drew something a marked drawing can’t have.')
  return withLegendRoom(apart, tree)
}
