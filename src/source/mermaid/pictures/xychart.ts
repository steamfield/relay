/** Reads an XY chart: its axes, its bars and lines, and where a chart with bars starts. */
import type { XyChartPointNode, XyChartTextNode } from '@mermaid-js/diagram-xychart/language'
import type { PictureSeries } from '../../../contract.js'
import { pictureTypes } from '../../../picture/kinds.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, notices, trimmed } from '../reading.js'
import { readSettings } from '../settings.js'
import { pictureGraph, type PictureGraph, type PictureReader } from './graph.js'
import { withDifferentNames } from './xychart-axes.js'
import { extendedRange, rangeLine } from './xychart-range.js'
import { beforeAxis, checkNumbers, parseChart, placesAxis, type ChartData, type ChartTree } from './xychart-tree.js'
import { rangeWarnings, seriesWarnings } from './xychart-warnings.js'

/** Reads the words of a label, and collects what Relay leaves out of it. */
type ReadLabel = (label: XyChartTextNode | undefined, keepsLines?: boolean) => string

/** @throws A positioned diagnostic, from the function it returns, at a label of more than 80 characters. */
function labelReader({ code, locate }: ChartTree, ignored: Set<string>): ReadLabel {
  return (label, keepsLines) => {
    if (!label) return ''
    const text = label.text.trim()
    const markdown = /^`[^`]*`$/.test(text)
    const quote = label.quoted ? 1 : 0
    const tick = markdown ? 1 : 0
    const { start, end } = trimmed(code, label.range.start + quote, label.range.end - quote)
    return pictureText({
      text: text.slice(tick, text.length - tick), markdown, keepsLines,
      range: locate({ start: start + tick, end: end - tick }),
    }, ignored)
  }
}

/** The last title wins, even an empty one, which leaves the title to the front matter. */
function readTitle({ document, code }: ChartTree, read: ReadLabel): string {
  const title = document.children.findLast((node) => node.type === 'Title')
  if (!title) return ''
  const range = trimmed(code, title.range.start + 'title'.length, title.range.end)
  return read({ text: title.text, quoted: code[range.start] === '"', range })
}

/** Mermaid's tree has the text of a point's label without its place, which is the quotes at the end. */
function pointLabel(code: string, { label: text, range: { end } }: XyChartPointNode): XyChartTextNode | undefined {
  if (text === undefined) return
  return { text, quoted: true, range: { start: code.lastIndexOf('"', end - 2), end } }
}

/**
 * Lists the bars and lines with each value where Mermaid plots it, which leaves out values past the last name.
 * @throws A positioned diagnostic for more series or values than Relay draws.
 */
function readSeries({ model, axes, plots, code, locate }: ChartTree, read: ReadLabel): PictureSeries[] {
  const { limits } = pictureTypes.xychart
  const categories = new Map(placesAxis(axes)?.categories?.map((node) => [node.text.trim(), node]))
  return model.plots.map(({ kind, data }, index) => {
    const { name, range, points } = plots[index]
    checkCount(index + 1, limits.series, 'bars and lines', locate(range))
    if (points.length > limits.values)
      checkCount(points.length, limits.values, 'values in one series', locate(points[limits.values].range))
    return {
      type: kind, name: read(name),
      points: data.map(({ x, y }, i) => {
        const label = y === undefined ? '' : read(pointLabel(code, points[i]))
        const place = categories.has(x) ? read(categories.get(x), true) : x
        // Mermaid accepts -0.
        return { x: place, ...(y !== undefined && { y: y || 0 }), ...(label && { label }) }
      }),
    }
  })
}

/** @throws A positioned diagnostic for a chart with more in it than Relay draws. */
function readData(tree: ChartTree, read: ReadLabel): ChartData {
  const { axes } = tree
  const last = (axis: 'x' | 'y') => axes.findLast((node) => node.axis === axis)
  const { categories: names, data: numbers } = placesAxis(axes) ?? {}
  const range = axes.findLast((node) => node.axis === 'y' && node.data)?.data
  const x: ChartData['x'] = { title: read(last('x')?.title) }
  if (names) x.names = names.map((name) => read(name, true))
  if (numbers) x.range = [Number(numbers.min) || 0, Number(numbers.max) || 0]
  const y: ChartData['y'] = { title: read(last('y')?.title) }
  const series = readSeries(tree, read)
  if (range) {
    const [from, to] = extendedRange(series, range)
    y.range = [Number(from) || 0, Number(to) || 0]
  }
  return { kind: 'xychart', x, y, series }
}

/** Adds what Mermaid has to be told: names that are all different, and the range that makes bars start at zero. */
function drawnSource({ axes, code, drawn, drawnAxes }: ChartTree, series: PictureSeries[]): string {
  const values = axes.filter(({ axis }) => axis === 'y')
  const title = values.at(-1)?.title?.range
  const line = rangeLine(series, {
    title: title ? code.slice(title.start, title.end) : '',
    range: values.findLast(({ data }) => data)?.data,
  })
  const named = withDifferentNames(drawn, placesAxis(drawnAxes))
  return line ? named + '\n' + line : named
}

function readXyChart(source: string): PictureGraph {
  const tree = parseChart(source)
  checkNumbers(tree)
  const { document, header, locate } = tree
  const ignored = new Set<string>()
  const read = labelReader(tree, ignored)
  const data = readData(tree, read)
  const settings = readSettings('xychart', source, locate, data.series.map(({ type }) => type))
  if ((tree.model.orientation ?? settings.options.chartOrientation) === 'horizontal') data.isLying = true
  const others = tree.warnings.filter(({ code }) => code !== beforeAxis)
  return pictureGraph({
    source, header, statements: document.children, locate, ignored, data,
    settings,
    title: readTitle(tree, read), drawn: drawnSource(tree, data.series),
    warnings: [...seriesWarnings(tree, data), ...rangeWarnings(tree, data.series), ...notices(others, locate)],
  })
}

/** XY charts. */
export const xychart: PictureReader = {
  header: /^xychart(?:-beta)?(?=[\s;]|$)/, name: 'xychart', called: 'an XY chart', admitted: true,
  read: readXyChart,
}
