/** Keeps the names an author gives the points of a line inside the chart, clear of each other and of the lines. */
import { rounded, textWidth } from './mermaid-svg.js'
import { placedText, textSize } from './xychart-markup.js'

interface Name {
  left: number
  right: number
  y: number
}
interface Point {
  x: number
  y: number
}

/** Mermaid writes these names at 12 px, which a chart one pixel wider than its column would take under 12. */
const written = 'font-size="12"'
const size = 13
const line = 15
const gap = 4
/** From Mermaid's place above a standing point to the place below it. */
const toBelow = 20
/** The most lines a name moves up. Any further, and it wouldn't be clear which point it belongs to. */
const mostLifts = 3
/** The radius of the dot a single point gets. */
const dot = 4
/** Half the height of the letters. */
const halfLetters = 5
const pointName = /<text [^>]*transform="translate\(([-\d.]+),([-\d.]+)\)[^>]*>(.*?)<\/text>/gs

const areApart = (a: Name, b: Name) =>
  a.right + gap <= b.left || b.right + gap <= a.left || Math.abs(a.y - b.y) >= line

const pointsOf = (group: string): Point[] =>
  (/<path d="([^"]*)"/.exec(group)?.[1].match(/[-\d.]+,[-\d.]+/g) ?? []).map((pair) => {
    const [x, y] = pair.split(',').map(Number)
    return { x, y }
  })

/** Where the letters of a value on a bar are, from where Mermaid hangs the text. */
const besideHook: Record<string, number> = { auto: -halfLetters, hanging: halfLetters }
const startsAt: Record<string, number> = { start: 0, middle: 0.5, end: 1 }

/** The places the values of the bars take. */
const valuesOf = (bars: readonly string[]): Name[] =>
  bars.flatMap((group) => [...group.matchAll(placedText)]).map(([text, x, y, words]) => {
    const width = textWidth(words, textSize)
    const left = +x - width * (startsAt[/ text-anchor="(\w+)"/.exec(text)?.[1] ?? 'start'] ?? 0)
    return { left, right: left + width, y: +y + (besideHook[/ dominant-baseline="(\w+)"/.exec(text)?.[1] ?? 'auto'] ?? 0) }
  })

/** Draws a dot where a line has a single point, because a path that goes nowhere paints nothing. */
const withDot = (group: string) =>
  group.replace(/<path d="M([-\d.]+),([-\d.]+)Z"([^>]*?) stroke-width="[^"]*"([^>]*>)/g,
    `<circle cx="$1" cy="$2" r="${dot / 2}"$3 stroke-width="${dot}"$4`)

/** Whether the line from one point to the next goes through the name. */
function crosses({ left, right, y }: Name, a: Point, b: Point): boolean {
  const [from, to] = a.x <= b.x ? [a, b] : [b, a]
  const start = Math.max(left, from.x)
  const end = Math.min(right, to.x)
  if (start > end) return false
  const heightAt = (x: number) => from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x || 1)
  const ends = from.x === to.x ? [from.y, to.y] : [heightAt(start), heightAt(end)]
  return Math.min(...ends) < y + halfLetters && Math.max(...ends) > y - halfLetters
}

/** Whether the dot of a single point is on the name. */
const hasDot = ({ left, right, y }: Name, at: Point) =>
  left < at.x + dot && right > at.x - dot && Math.abs(at.y - y) < halfLetters + dot

/** The part of the drawing that point names can use. */
export interface Room {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * Finds a place for every point name in the groups of a chart's lines. The first is Mermaid's, moved inside when it
 * would hang over the edge. Then come the one below and those further up. A name without a free place is left out,
 * and the table has it.
 *
 * @param bars - The groups of the bars as they are drawn, whose values the names keep clear of.
 * @returns The groups, and how far the names reach to the right.
 */
export function pointNamesApart(groups: readonly string[], bars: readonly string[], room: Room, lying: boolean) {
  const paths = groups.map(pointsOf)
  const isOnLine = (name: Name) =>
    paths.some((points) => points.length === 1
      ? hasDot(name, points[0])
      : points.some((point, i) => i > 0 && crosses(name, points[i - 1], point)))
  const placed = valuesOf(bars)
  let reach = room.right
  const lines = groups.map((group) =>
    withDot(group).replaceAll(written, `font-size="${size}"`).replace(pointName, (text, x, y, words) => {
      const width = textWidth(words, size)
      // Beside lying bars a name starts next to its point, and Mermaid puts the middle of it over a standing one.
      const left = lying ? +x : Math.max(room.left + gap, Math.min(+x - width / 2, room.right - width))
      const moves = [0, lying ? line : toBelow, ...Array.from({ length: mostLifts }, (_, i) => -line * (i + 1))]
      const free = moves.map((move): Name => ({ left, right: left + width, y: +y + move })).filter((name) =>
        name.y - halfLetters >= room.top && name.y + halfLetters <= room.bottom
        && placed.every((other) => areApart(name, other)))
      const best = free.find((name) => !isOnLine(name)) ?? free[0]
      if (!best) return ''
      placed.push(best)
      reach = Math.max(reach, best.right)
      const at = rounded(lying ? left : left + width / 2)
      return text.replace(/translate\([^)]*\)/, `translate(${at},${rounded(best.y)})`)
    }))
  return { lines, reach }
}
