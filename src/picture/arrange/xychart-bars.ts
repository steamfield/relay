/** Makes room for the bars of an XY chart: side by side, clear of the next place, and only with values that fit. */
import { rounded, textWidth } from './mermaid-svg.js'
import { bar, boxesOf, isAt, placedText, rounding, textSize } from './xychart-markup.js'

/** A standing bar has to be this high to have its value in it. */
const leastBar = 20
/** Around a value in a lying bar. */
const besideValue = 8
/** How much of the distance to the next bar a bar takes, when Mermaid's own is too broad. */
const filled = 0.8

/** Takes out each value that would hang out of its bar. The table has the number. */
function withoutCrampedValues(group: string, lying: boolean, hasValuesOutside: boolean): string {
  const bars = boxesOf(group)
  return group.replace(placedText, (text, x, y, words) => {
    const own = bars.find((box) =>
      lying ? isAt(box.y + box.height / 2, +y) : isAt(box.x + box.width / 2, +x))
    if (!own) throw new Error('Mermaid drew a value without its bar.')
    const isInside = lying ? +x > own.x && +x < own.x + own.width : +y > own.y && +y < own.y + own.height
    if (hasValuesOutside && !isInside) return text
    const hasRoom = lying ? own.width >= textWidth(words, textSize) + besideValue : own.height >= leastBar
    return hasRoom ? text : ''
  })
}

/** The breadth all bars at one place can have, or `Infinity` with one place. Without names Mermaid lets them overlap. */
function mostBreadth(groups: readonly string[], lying: boolean): number {
  const middles = groups.flatMap(boxesOf)
    .map(({ x, y, width, height }) => (lying ? y + height / 2 : x + width / 2)).toSorted((a, b) => a - b)
  const distances = middles.slice(1).map((middle, i) => middle - middles[i])
  return Math.min(...distances.filter((distance) => distance > 2 * rounding)) * filled
}

/** Gives a bar its own share of the place that Mermaid gives to the bars of every series. */
function inItsShare(group: string, place: number, { count, most }: { count: number; most: number }, lying: boolean) {
  return group.replace(bar, (_, tag, x, y, width, height) => {
    const breadth = lying ? +height : +width
    const share = Math.min(breadth, most) / count
    const start = (breadth - share * count) / 2 + place * share
    const box = lying ? { x, y: rounded(+y + start), width, height: rounded(share) }
      : { x: rounded(+x + start), y, width: rounded(share), height }
    return `${tag}x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"`
  })
}

/** Puts the bars of every series side by side, in the order of the groups. */
export function barsApart(groups: readonly string[], lying: boolean, hasValuesOutside: boolean): string[] {
  const room = { count: groups.length, most: mostBreadth(groups, lying) }
  const areNarrow = groups.some((group) => boxesOf(group).some((box) => (lying ? box.height : box.width) > room.most))
  // Mermaid sized the values for the bars it drew.
  const valuesIn = (group: string) =>
    (areNarrow ? group.replace(placedText, '') : withoutCrampedValues(group, lying, hasValuesOutside))
  return groups.map((group, i) => inItsShare(valuesIn(group), i, room, lying))
}
