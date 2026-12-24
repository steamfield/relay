/** Corrects what Mermaid drew of an XY chart: where bars, the axis line and names are, and which numbers are shown. */
import { hiddenMark, type SeriesTypes } from '../kinds.js'
import { rounded, textWidth, viewBoxOf, withViewBox, type Box } from './mermaid-svg.js'
import { barsApart } from './xychart-bars.js'
import {
  axisLine, boxesOf, isAt, isLying, labelsOf, placedText, plotGroup, textSize, textsOf, type Placed,
} from './xychart-markup.js'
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

/** The height of a line of a name. */
const textLine = 16.1
const sin45 = Math.SQRT1_2
/** Under the axis line, where a turned name ends. */
const underAxis = 8
/** Between two numbers along the bottom or the top. */
const betweenNumbers = 8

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
  const bars = barsApart(
    groups.filter(({ type }) => type === 'bar').map(({ markup }) => markup), lying, hasValuesOutside)
  const lines = groups.filter(({ type }) => type === 'line').map(({ markup }) => markup)
  const forNames = roomForPoints(svg, lying)
  const named = pointNamesApart(lines, bars, forNames, lying)
  const ordered = [...bars, ...named.lines]
  const drawn = svg.replace(plotGroup, () => ordered.shift()!)
  const hasNames = lines.some((markup) => markup.includes('<text '))
  // Mermaid keeps room on both sides for names over the first and last points, which are now inside.
  const trimmed = hasNames && !lying ? withViewBox(drawn, { x: 0, width: forNames.right + 1 }) : drawn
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
    const needed = across ? Math.max(...texts.map(({ words }) => textWidth(words, textSize))) + betweenNumbers : textLine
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
        .replace(/translate\([^)]*\)/, `translate(${rounded(+x + back)},${rounded(axisY + underAxis)})`)
    }))
}

/** How far the names reach in the widest system font. */
function reachOf(texts: readonly Placed[], names: readonly string[], isTurned: boolean, lying: boolean) {
  const reaches = texts.map(({ x, y }, i) => {
    const width = textWidth(names[i], textSize)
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
  const { x, y, width, height } = viewBoxOf(svg)
  const start = Math.min(x, Math.floor(left))
  const end = Math.max(x + width, Math.ceil(right))
  return withViewBox(svg, { x: start, width: end - start, height: Math.max(height, Math.ceil(bottom - y)) })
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
