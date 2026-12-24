/** Keeps the names an author gives the points of a line inside the chart, clear of each other and of the lines. */
import { rowWidth } from '../../layout/type.mjs'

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
const size = { written: 'font-size="12"', drawn: 'font-size="13"' }
const line = 15
const gap = 4
/** From Mermaid's place above a standing point to the place below it. */
const toBelow = 20
/** The most lines a name moves up. Any further, and it wouldn't be clear which point it belongs to. */
const mostLifts = 3
/** Half the height of the letters. */
const halfLetters = 5
const pointName = /<text [^>]*transform="translate\(([-\d.]+),([-\d.]+)\)[^>]*>(.*?)<\/text>/gs

const round = (value: number) => Math.round(value * 1000) / 1000
const areApart = (a: Name, b: Name) =>
  a.right + gap <= b.left || b.right + gap <= a.left || Math.abs(a.y - b.y) >= line

const pointsOf = (group: string): Point[] =>
  (/<path d="([^"]*)"/.exec(group)?.[1].match(/[-\d.]+,[-\d.]+/g) ?? []).map((pair) => {
    const [x, y] = pair.split(',').map(Number)
    return { x, y }
  })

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
 * @returns The groups, and how far the names reach to the right.
 */
export function pointNamesApart(groups: readonly string[], room: Room, lying: boolean) {
  const paths = groups.map(pointsOf)
  const isOnLine = (name: Name) =>
    paths.some((points) => points.some((point, i) => i > 0 && crosses(name, points[i - 1], point)))
  const placed: Name[] = []
  let reach = room.right
  const lines = groups.map((group) =>
    group.replaceAll(size.written, size.drawn).replace(pointName, (text, x, y, words) => {
      const width = rowWidth(words, false)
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
      const at = round(lying ? left : left + width / 2)
      return text.replace(/translate\([^)]*\)/, `translate(${at},${round(best.y)})`)
    }))
  return { lines, reach }
}
