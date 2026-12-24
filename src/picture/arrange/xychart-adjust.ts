/** Corrects what Mermaid drew of an XY chart: where bars, the axis line and names are, and which numbers are shown. */
import { rowWidth } from '../../layout/type.mjs'
import { hiddenMark, type SeriesTypes } from '../kinds.js'
import { pointNamesApart, type Room } from './xychart-points.js'

interface Chart {
  series: SeriesTypes
  /** Left out on an axis of numbers. */
  names?: readonly string[]
  /** The names along the bottom are at 45 degrees. */
  isTurned: boolean
  /** Its author wants the values beside the bars. */
  hasValuesOutside: boolean
}
interface Box {
  x: number
  y: number
  width: number
  height: number
}
/** One text of Mermaid's, with its place taken from its `transform`. */
interface Placed {
  x: number
  y: number
  words: string
}

/** The font size of names and numbers. `rowWidth` measures at 13 px. */
const textSize = 14
const textLine = 16.1
const measured = 13
const sin45 = Math.SQRT1_2
/** Under the axis line, where a turned name ends. */
const underAxis = 8
/** A standing bar has to be this high to have its value in it. */
const leastBar = 20
/** Around a value in a lying bar, and between two numbers along the bottom or the top. */
const besideNumber = 8
/** How far apart two places can be that Mermaid rounded from the same number. */
const rounding = 0.05
/** How much of the distance to the next bar a bar takes, when Mermaid's own is too broad. */
const filled = 0.8

const inner = String.raw`(?:<(?!/?g[ >])[^>]*>|[^<])*`
const plotGroup = new RegExp(
  `<g class="(bar|line)-plot-\\d+"(?:/>|>${inner}(?:<g class="labels">${inner}</g>)?</g>)`,
  'g',
)
const bar = /(<rect )x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g
const placedText = /<text [^>]*transform="translate\(([-\d.]+),([-\d.]+)\)[^>]*>(.*?)<\/text>/gs
const axisLine = /(<g class="axisl?-line"><path d=")M([-\d.]+),([-\d.]+)L([-\d.]+),([-\d.]+)"/
const labelsOf = (axis: string) =>
  new RegExp(`(<g class="${axis}-axis">(?:<g class="axisl?-line">${inner}</g>)?<g class="label">)(${inner})(?=</g>)`)

const short = (value: number) => Math.round(value * 1000) / 1000
const isAt = (a: number, b: number) => Math.abs(a - b) <= rounding
const widthOf = (words: string) => (rowWidth(words, false) * textSize) / measured
/** Whether the bars lie down. Only then is the axis with a line on the left, and Mermaid spells it this way. */
const isLying = (svg: string) => svg.includes('<g class="axisl-line">')

const boxesOf = (group: string): Box[] =>
  [...group.matchAll(bar)].map(([, , x, y, width, height]) => ({ x: +x, y: +y, width: +width, height: +height }))
const textsOf = (labels: string): Placed[] =>
  [...labels.matchAll(placedText)].map(([, x, y, words]) => ({ x: +x, y: +y, words }))

/** Takes out each value that would hang out of its bar. The table has the number. */
function withoutCrampedValues(group: string, lying: boolean, hasValuesOutside: boolean): string {
  const bars = boxesOf(group)
  return group.replace(placedText, (text, x, y, words) => {
    const own = bars.find((box) =>
      lying ? isAt(box.y + box.height / 2, +y) : isAt(box.x + box.width / 2, +x))
    if (!own) throw new Error('Mermaid drew a value without its bar.')
    const isInside = lying ? +x > own.x && +x < own.x + own.width : +y > own.y && +y < own.y + own.height
    if (hasValuesOutside && !isInside) return text
    const hasRoom = lying ? own.width >= widthOf(words) + besideNumber : own.height >= leastBar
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
    const box = lying ? { x, y: short(+y + start), width, height: short(share) }
      : { x: short(+x + start), y, width: short(share), height }
    return `${tag}x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"`
  })
}

/** Where the names of points can be: between the value axis and the right edge, and not on the names of the other. */
function roomForPoints(svg: string, lying: boolean): Room {
  const [x1, y1, , y2] = axisLine.exec(svg)?.slice(2).map(Number) ?? []
  const right = Number(/<rect width="([\d.]+)"/.exec(svg)?.[1])
  return lying ? { left: x1, right, top: y1, bottom: y2 } : { left: x1, right, top: 0, bottom: y1 }
}

/** Puts the bars side by side in the order of their series, and every line in front of them with its names. */
function plotsApart(svg: string, { series, hasValuesOutside }: Chart, lying: boolean): string {
  const groups = [...svg.matchAll(plotGroup)].map(([markup, type]) => ({ markup, type }))
  if (groups.length !== series.length || groups.some(({ type }, i) => type !== series[i]))
    throw new Error('Mermaid drew other series than the chart has.')
  const bars = groups.filter(({ type }) => type === 'bar').map(({ markup }) => markup)
  const lines = groups.filter(({ type }) => type === 'line').map(({ markup }) => markup)
  const forNames = roomForPoints(svg, lying)
  const named = pointNamesApart(lines, forNames, lying)
  const room = { count: bars.length, most: mostBreadth(bars, lying) }
  const areNarrow = bars.some((markup) => boxesOf(markup).some((box) => (lying ? box.height : box.width) > room.most))
  // Mermaid sized the values for the bars it drew.
  const valuesIn = (markup: string) =>
    (areNarrow ? markup.replace(placedText, '') : withoutCrampedValues(markup, lying, hasValuesOutside))
  const ordered = [
    ...bars.map((markup, i) => inItsShare(valuesIn(markup), i, room, lying)),
    ...named.lines,
  ]
  const drawn = svg.replace(plotGroup, () => ordered.shift()!)
  const hasNames = lines.some((markup) => markup.includes('<text '))
  // Mermaid keeps room on both sides for names over the first and last points, which are now inside.
  const trimmed = hasNames && !lying
    ? drawn.replace(/viewBox="[-\d.]+ ([-\d.]+) [-\d.]+/, `viewBox="0 $1 ${forNames.right + 1}`) : drawn
  return withRoom(trimmed, { left: 0, right: named.reach, bottom: 0 })
}

/**
 * Moves the axis line to the zero, which Mermaid draws past the end of the scale. It stays where it is when the
 * scale has no zero, or when the bars start somewhere else.
 */
function axisAtZero(svg: string, lying: boolean): string {
  if (!axisLine.test(svg)) throw new Error('Mermaid drew no axis line.')
  const values = textsOf(labelsOf(lying ? 'top' : 'left').exec(svg)?.[2] ?? '')
  const label = values.find(({ words }) => words === '0')
  if (!label) return svg
  const zero = lying ? label.x : label.y
  const bars = [...svg.matchAll(plotGroup)].flatMap(([group, type]) => (type === 'bar' ? boxesOf(group) : []))
  const startsThere = ({ x, y, width, height }: Box) =>
    lying ? isAt(x, zero) || isAt(x + width, zero) : isAt(y, zero) || isAt(y + height, zero)
  if (!bars.every(startsThere)) return svg
  return svg.replace(axisLine, (_, start, x1, y1, x2, y2) =>
    start + (lying ? `M${zero},${y1}L${zero},${y2}"` : `M${x1},${zero}L${x2},${zero}"`))
}

/** Leaves out every second number of an axis, or more, until they stay clear of each other. The zero stays. */
function numbersApart(svg: string, axis: 'left' | 'top' | 'bottom'): string {
  return svg.replace(labelsOf(axis), (whole, start, labels) => {
    const texts = textsOf(labels)
    if (texts.length < 2) return whole
    const [first, second] = texts
    const across = axis !== 'left'
    const distance = Math.abs(across ? second.x - first.x : second.y - first.y)
    const needed = across ? Math.max(...texts.map(({ words }) => widthOf(words))) + besideNumber : textLine
    const every = Math.ceil(needed / distance)
    const kept = Math.max(0, texts.findIndex(({ words }) => words === '0')) % every
    let place = 0
    return start + labels.replace(placedText, (text: string) => (place++ % every === kept ? text : ''))
  })
}

/** Hangs each turned name by its end, with the middle of that end under its bar. */
function endsUnderBars(svg: string, names: readonly string[], axisY: number): string {
  const linesIn = (name: string) => name.split('\n').length
  const most = Math.max(...names.map(linesIn))
  let place = 0
  return svg.replace(labelsOf('bottom'), (_, start, labels) =>
    start + labels.replace(placedText, (text: string, x: string) => {
      // Mermaid moves every name to the left by the height of the highest one.
      const back = ((most - linesIn(names[place++])) * textLine * sin45) / 2
      return text
        .replace('text-anchor="middle"', 'text-anchor="end"')
        .replace(/translate\([^)]*\)/, `translate(${short(+x + back)},${short(axisY + underAxis)})`)
    }))
}

/** How far the names reach in the widest system font. */
function reachOf(texts: readonly Placed[], names: readonly string[], isTurned: boolean, lying: boolean) {
  const reaches = texts.map(({ x, y }, i) => {
    const width = widthOf(names[i])
    const height = names[i].split('\n').length * textLine
    if (lying) return { left: x - width, right: x, bottom: y }
    if (isTurned) return { left: x - width * sin45, right: x, bottom: y + (width + height) * sin45 }
    return { left: x - width / 2, right: x + width / 2, bottom: y }
  })
  return {
    left: Math.min(...reaches.map(({ left }) => left)),
    right: Math.max(...reaches.map(({ right }) => right)),
    bottom: Math.max(...reaches.map(({ bottom }) => bottom)),
  }
}

/** Widens the drawing to where its names reach. */
function withRoom(svg: string, { left, right, bottom }: ReturnType<typeof reachOf>): string {
  return svg.replace(/viewBox="([^"]*)"/, (_, box: string) => {
    const [x, y, width, height] = box.split(' ').map(Number)
    const start = Math.min(x, Math.floor(left))
    const end = Math.max(x + width, Math.ceil(right))
    return `viewBox="${start} ${y} ${end - start} ${Math.max(height, Math.ceil(bottom - y))}"`
  })
}

/**
 * Makes Mermaid's drawing of a chart say what its data says, at any width.
 *
 * @throws If a series, the axis line or a name isn't in the drawing.
 */
export function adjustXyChart(svg: string, chart: Chart): string {
  const { names, isTurned } = chart
  const lying = isLying(svg)
  const axisY = Number(axisLine.exec(svg)?.[3])
  let adjusted = axisAtZero(plotsApart(svg.replaceAll(hiddenMark, ''), chart, lying), lying)
  adjusted = numbersApart(adjusted, lying ? 'top' : 'left')
  const nameAxis = lying ? 'left' : 'bottom'
  if (!names) return numbersApart(adjusted, nameAxis)
  if (isTurned) adjusted = endsUnderBars(adjusted, names, axisY)
  const texts = textsOf(labelsOf(nameAxis).exec(adjusted)?.[2] ?? '')
  if (texts.length !== names.length) throw new Error('Mermaid left out the names of an axis.')
  return withRoom(adjusted, reachOf(texts, names, isTurned, lying))
}
