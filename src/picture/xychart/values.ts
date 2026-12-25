/** Finds clear space for amounts and point labels. */
import type { Picture } from '../../contract.js'
import { wordsWidth } from '../drawing/measure.js'
import type { Area } from '../drawing/print.js'
import type { Bars } from './bars.js'
import type { Lines } from './lines.js'
import type { Plot } from './names.js'
import { numbers } from '../numbers.js'
import type { Scales } from './scale.js'

interface Caption extends Area {
  lines: string[]
  inside?: number
  point?: number
  annotation?: boolean
}

function touches(a: Area, b: Area) {
  return a.x < b.x + b.width + 2 && b.x < a.x + a.width + 2 &&
    a.y < b.y + b.height + 2 && b.y < a.y + a.height + 2
}

type Point = { x: number, y: number }

function crosses(box: Area, a: Point, b: Point, gap: number) {
  // Clip the segment to the box along each dimension, keeping the same interval on both.
  let start = 0
  let end = 1
  for (const axis of ['x', 'y'] as const) {
    const near = box[axis] - gap - a[axis]
    const far = box[axis] + (axis === 'x' ? box.width : box.height) + gap - a[axis]
    const delta = b[axis] - a[axis]
    if (!delta) {
      if (near > 0 || far < 0) return false
    } else {
      start = Math.max(start, (delta > 0 ? near : far) / delta)
      end = Math.min(end, (delta > 0 ? far : near) / delta)
    }
  }
  return start <= end
}

function clear(box: Area, lines: Lines, taken: Caption[], gap: number) {
  return !taken.some(other => touches(box, other)) &&
    !lines.some(({ dots }) => dots.some((dot, i) => crosses(box, dots[i - 1] ?? dot, dot, gap)))
}

function amounts(bars: Bars, lines: Lines, lying: boolean, outside: boolean, plot: Plot, taken: Caption[]) {
  const bottomPadding = bars.some(b => b.amount < 0) ? 24 : 2
  const bottom = plot.y + plot.height + (lying ? 0 : bottomPadding)
  const texts = numbers(bars.map(bar => bar.amount))
  for (const [i, bar] of bars.entries()) {
    const { end, center, thick, length, amount } = bar
    const width = wordsWidth(texts[i], 14, 600)
    const height = 14
    const along = lying ? width : height
    const across = lying ? height : width
    const sign = (amount < 0 ? -1 : 1) * (lying ? 1 : -1)
    for (const inside of [false, true]) {
      if (inside && (outside || length < along + 10 || thick < across + 2)) break
      const at = end + sign * (inside ? -along / 2 - 8 : along / 2 + (lying ? 8 : 10))
      const x = (lying ? at : center + (inside ? 2 : 0)) - width / 2
      const y = (lying ? center + (inside ? 2 : 0) : at) - height / 2
      const box = { x, y, width, height }
      if (x < (lying ? plot.x - 6 : plot.x) || x + width > plot.outerWidth - 2 ||
        y < (lying ? plot.y : plot.y - 24) || y + height > bottom) continue
      if (!inside && bars.some(b => b !== bar && (touches(box, b.face) || touches(box, b.color)))) continue
      const middle = { x: x + width / 2, y: y + height / 2, width: 0, height: 0 }
      // A sloping line can pass just beyond a corner while the number itself is clear.
      const letters = { ...box, x: x + 3, width: width - 6 }
      if (!clear(letters, lines, taken, 6) || !clear(middle, lines, [], 14)) continue
      taken.push({ ...box, lines: [texts[i]], inside: inside ? bar.id : undefined })
      break
    }
  }
}

// Both the middle and the nearest edge must point to the same mark, even on a long label.
function belongs(box: Area, own: Point, marks: Point[]) {
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const center = (p: Point) => (p.x - cx) ** 2 + (p.y - cy) ** 2
  const edge = (p: Point) => Math.max(0, Math.abs(p.x - cx) - box.width / 2) ** 2 +
    Math.max(0, Math.abs(p.y - cy) - box.height / 2) ** 2
  const distance = center(own)
  const gap = edge(own)
  return distance <= 56 ** 2 && gap <= 24 ** 2 &&
    // Marks at one place share its label.
    !marks.some(p => (p.x !== own.x || p.y !== own.y) && (center(p) <= distance || edge(p) <= gap))
}

const around = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, 1], [1, 1], [-1, -1]]

function beside(dot: Point, text: string, plot: Plot, marks: Point[], lying: boolean, ways: number[][],
  fit: (box: Area) => Area | undefined) {
  // The tallest bar's label uses the room its amount would have.
  const top = plot.y - (lying ? 0 : 26)
  const right = lying ? plot.outerWidth - 2 : plot.x + plot.width
  const bottom = plot.y + plot.height
  const width = wordsWidth(text, 13)
  const height = 17
  if (width > plot.width) return
  for (const distance of [12, 20]) {
    for (const [dx, dy] of ways) {
      const x = Math.max(plot.x, Math.min(right - width, dot.x - width / 2 + dx * (distance + width / 2)))
      const y = Math.max(top, Math.min(bottom - height, dot.y - height / 2 + dy * (distance + height / 2)))
      const box = fit({ x, y, width, height })
      if (box && belongs(box, dot, marks)) return { ...box, lines: [text] }
    }
  }
}

/** Slides words sideways onto the colored part of the bar around them, where one color is behind them all. */
function onto(bars: Bars, box: Area) {
  for (const { id, face, color } of bars) {
    const left = Math.max(face.x, color.x) + 2
    const right = face.x + face.width - 2 - box.width
    const x = Math.max(left, Math.min(right, box.x))
    if (left <= right && Math.abs(x - box.x) <= 5 && box.y >= Math.max(face.y, color.y) + 2 &&
      box.y + box.height <= face.y + face.height - 2) return { id, box: { ...box, x } }
  }
}

/** Leaves an amount in the table when neither side of the end is clear. */
export function captions(bars: Bars, lines: Lines, plot: Plot, s: Scales, options: Picture['options'], lying: boolean) {
  const taken: Caption[] = []
  const base = plot.value(s.axis.zero)
  const free = (box: Area) => {
    const start = lying ? box.x : box.y
    const isFree = (start > base + 3 || start + (lying ? box.width : box.height) < base - 3) &&
      !bars.some(b => touches(box, b.face) || touches(box, b.color)) && clear(box, lines, taken, 10)
    return isFree ? box : undefined
  }
  const onBar = (box: Area) => {
    const place = onto(bars, box)?.box
    return place && clear(place, lines, taken, 6) ? place : undefined
  }
  const tips = bars.map(({ center, end }) => lying ? { x: end, y: center } : { x: center, y: end })
  const marks = [...tips, ...lines.flatMap(line => line.dots)]
  for (const [i, { label, amount }] of bars.entries()) {
    if (!label) continue
    // Anywhere but straight past the bar's end, it could be read as the next bar's.
    const out = amount < 0 ? -1 : 1
    const place = beside(tips[i], label, plot, marks, lying, [lying ? [out, 0] : [0, -out]], free)
    if (place) taken.push({ ...place, annotation: true })
  }
  for (const { id, dots } of lines) for (const dot of dots) {
    if (!dot.label) continue
    const place = beside(dot, dot.label, plot, marks, lying, around, free)
    if (place) {
      taken.push({ ...place, point: id, annotation: true })
      continue
    }
    const within = beside(dot, dot.label, plot, marks, lying, around, onBar)
    if (within) taken.push({ ...within, inside: onto(bars, within)?.id, annotation: true })
  }
  if (s.bars === 1 && options.showDataLabel !== false)
    amounts(bars, lines, lying, !!options.showDataLabelOutsideBar, plot, taken)
  return taken
}
