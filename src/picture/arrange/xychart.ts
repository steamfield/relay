/** How an XY chart is drawn: its size, the values in its bars, and names that turn when they need room. */
import type { Picture, PictureData } from '../../contract.js'
import { labelWidth } from '../../layout/type.mjs'
import type { Arrange, Arrangement } from '../arrangement.js'
import { seriesOf } from '../kinds.js'
import { adjustXyChart } from './xychart-adjust.js'

type Chart = Extract<PictureData, { kind: 'xychart' }>
interface Size {
  width: number
  height: number
}
interface Names {
  count: number
  /** In pixels, in the widest system font. */
  widest: number
  /** The most lines in one name. */
  lines: number
}

const wideSize: Size = { width: 720, height: 340 }
const phoneSize: Size = { width: 328, height: 280 }
/** Room for a scale, the names under it and a title. */
const leastHeight = 160
/** The font size of the names, as a share of the 12 px that `labelWidth` measures. */
const nameScale = 14 / 12
const nameLine = 16
/** Between two names that are level. */
const nameGap = 8
/** What the numbers of the value axis take, up to three digits, and the pixels each digit more takes. */
const axisRoom = 48
const mostDigits = 3
const digitRoom = 9
/** What one name takes along the axis, turned or beside a lying bar. */
const turnedRoom = 26
/** What another line of a turned name takes along the axis. */
const turnedLine = 23
/** How much of a turned name's length is height, with a little to spare. */
const rise = 0.71
/** Titles of the axes as large as the names, and an axis line as thin as the edge of a bar. */
const axes = { xAxis: { titleFontSize: 14, axisLineWidth: 1.25 }, yAxis: { titleFontSize: 14 } }
/** Mermaid leaves out the names of lying bars when they take more of the width than this. */
const mostForNames = 0.75

function namesOf({ x }: Chart): Names | undefined {
  if (!x.names) return
  return {
    count: x.names.length,
    widest: Math.max(...x.names.map((name) => labelWidth(name) * nameScale)),
    lines: Math.max(...x.names.map((name) => name.split('\n').length)),
  }
}

/** Mermaid reads `horizontal` only in small letters, and any other word in the header is a standing chart. */
function isLying({ source, options }: Picture): boolean {
  const written = /^[ \t]*xychart(?:-beta)?[ \t]+(horizontal|vertical)\b/im.exec(source)?.[1]
  return (written ?? options.chartOrientation) === 'horizontal'
}

/** The size its author or Relay chose, made smaller for a narrow column, but never too small to draw. */
function chosenSize({ options }: Picture, column: number): Size {
  const width = Number(options.width ?? wideSize.width)
  const height = Number(options.height ?? wideSize.height)
  const scale = Math.min(1, Math.max(column, phoneSize.width) / width)
  return { width: Math.round(width * scale), height: Math.max(leastHeight, Math.round(height * scale)) }
}

/** What the numbers of the value axis take beside standing bars. */
function valueAxisRoom({ series }: Chart): number {
  const values = series.flatMap(({ points }) => points.map(({ y = 0 }) => Math.trunc(y)))
  const digits = Math.max(...values.map((value) => String(value).length))
  return axisRoom + digitRoom * Math.max(0, digits - mostDigits)
}

/** Makes a chart of lying bars large enough for every name beside them. */
const sizeForLying = ({ width, height }: Size, { count, widest, lines }: Names): Size => ({
  width: Math.max(width, Math.ceil(widest / mostForNames)),
  height: Math.max(height, axisRoom + count * (turnedRoom + nameLine * (lines - 1))),
})

/** Makes a chart large enough for turned names, and leaves the bars as high as they were. */
const sizeForTurned = ({ width, height }: Size, { count, widest, lines }: Names, besides: number): Size => ({
  width: Math.max(width, besides + count * (turnedRoom + turnedLine * (lines - 1))),
  height: Math.round(height + (widest + nameLine * lines) * rise),
})

/** Finds the size at which every name has room, and whether the names have to turn for it. */
function fitted(chart: Chart, size: Size, lying: boolean): { size: Size; isTurned: boolean } {
  const names = namesOf(chart)
  if (!names) return { size, isTurned: false }
  if (lying) return { size: sizeForLying(size, names), isTurned: false }
  const besides = valueAxisRoom(chart)
  if (names.widest + nameGap > (size.width - besides) / names.count)
    return { size: sizeForTurned(size, names, besides), isTurned: true }
  return { size: { ...size, height: size.height + nameLine * (names.lines - 1) }, isTurned: false }
}

/** Lists the drawing with values in its bars, when there can be any, and then the one without. */
export const arrangeXyChart: Arrange = (picture, mode, column) => {
  const chart = picture.data as Chart
  const { showDataLabel, showDataLabelOutsideBar } = picture.options
  const chosen = mode === 'phone' ? phoneSize : chosenSize(picture, column)
  const { size, isTurned } = fitted(chart, chosen, isLying(picture))
  const series = seriesOf(chart)
  const hasValuesOutside = showDataLabelOutsideBar === true
  const xAxis = { ...axes.xAxis, labelRotation: isTurned ? -45 : 0 }
  const chartWith = (hasValues: boolean): Arrangement => ({
    config: { ...size, showDataLabel: hasValues, ...axes, xAxis },
    adjust: (svg) => adjustXyChart(svg, { series, names: chart.x.names, isTurned, hasValuesOutside }),
  })
  // Bars side by side are too narrow for their values, and Mermaid would write those for the bars it drew.
  const canHaveValues = series.filter((type) => type === 'bar').length === 1 && showDataLabel !== false
  return canHaveValues ? [chartWith(true), chartWith(false)] : [chartWith(false)]
}
