/** Makes room for the words of a pie, which Mermaid measures with a narrower font than some readers have. */
import { rowWidth } from '../layout/type.mjs'
import type { Marked, MarkedElement } from './svg.js'

const percentage = /<text [^>]*font-size="([\d.]+)" x="([-\d.]+)" y="([-\d.]+)" text-anchor="middle">([\d.]+%)<\/text>/g
/** A little more than a digit takes, as a share of the size. A percent sign is wider, and a point narrower. */
const digit = 0.68
/** The size `rowWidth` measures. */
const measured = 13

/**
 * Drops the percentage of a slice that would cover the one of a larger slice. Mermaid writes them all in the
 * middle of their slices, however thin those are. The legend and the table still say every value.
 */
export function withoutOverlaps(svg: string): string {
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

const wordsOf = ({ children }: MarkedElement): string =>
  children.map((child) => (typeof child === 'string' ? child : wordsOf(child))).join('')

/** Where an entry of the legend starts. Words with a style of their own start at their first piece. */
function startOf({ attributes, children }: MarkedElement): number {
  const [first] = children
  return Number(attributes.x ?? (typeof first === 'object' ? first.attributes.x : 0))
}

/** Where the longest line of the legend ends. Every entry is in a group of its own that isn't moved. */
function legendEnd({ children }: Marked): number {
  const lines = children.flatMap((group) => (group.attributes.transform ? [] : group.children))
  return Math.max(0, ...lines.map((line) => {
    if (typeof line === 'string' || line.name !== 'text' || line.attributes['text-anchor'] !== 'start') return 0
    return startOf(line) + (rowWidth(wordsOf(line), false) * Number(line.attributes['font-size'])) / measured
  }))
}

/** Widens a drawing on the right until its legend fits in any system font. */
export function withLegendRoom(svg: string, tree: Marked): { svg: string; tree: Marked } {
  const { x, y, width, height } = tree.viewBox
  const needed = Math.ceil(legendEnd(tree) - x)
  if (needed <= width) return { svg, tree }
  const viewBox = { x, y, width: needed, height }
  return { svg: svg.replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${needed} ${height}"`), tree: { ...tree, viewBox } }
}
