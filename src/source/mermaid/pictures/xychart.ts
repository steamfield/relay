/** Reads an XY chart: its axes, its bars and lines, and where a chart with bars starts. */
import {
  parseXyChart, type XyChartAxisNode, type XyChartDocument, type XyChartPlotNode, type XyChartPointNode,
  type XyChartStatementNode, type XyChartTextNode,
} from '@mermaid-js/diagram-xychart/language'
import type { PictureData, PictureSeries } from '../../../contract.js'
import { hiddenMark, pictureTypes } from '../../../picture/kinds.js'
import { seriesNames } from '../../../picture/series-names.js'
import type { Notice } from '../../notices.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate, type Range } from '../parse.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, notices, trimmed } from '../reading.js'
import { commonRepair, type Problem } from '../repairs.js'
import { readSettings } from '../settings.js'
import { only, pictureGraph, placed, type PictureGraph, type PictureReader } from './graph.js'
import { rangeLine } from './xychart-range.js'

type ChartData = Extract<PictureData, { kind: 'xychart' }>

/** An XY chart Mermaid accepted. */
interface ChartTree {
  document: XyChartDocument
  model: ReturnType<typeof parseXyChart>['model']
  axes: XyChartAxisNode[]
  /** In the order of `model.plots`. */
  plots: XyChartPlotNode[]
  /** The source with front matter, directives and comments blanked. */
  code: string
  header: Range
  locate: Locate
}

/** Reads the words of a label, and collects what Relay leaves out of it. */
type ReadLabel = (label: XyChartTextNode | undefined) => string

/** Mermaid draws every larger number as this one. */
const largest = 1e300
const beforeAxis = 'XYCHART_PLOT_BEFORE_AXIS'

const isAxis = (node: XyChartStatementNode): node is XyChartAxisNode => node.type === 'Axis'
const isPlot = (node: XyChartStatementNode): node is XyChartPlotNode => node.type === 'Plot'

/** Gives a repair for a statement Mermaid can't read. */
function repair(problem: Problem): string {
  const expects = (start: string) => problem.expected?.some((text) => text.startsWith(start))
  if (expects('a number')) return 'Write a plain number here, such as 1000 or 3.5.'
  if (expects('`,` and a value')) return 'Write plain numbers with commas between them, as in [12, 18, 9].'
  if (expects('`-->`')) return 'Write a range such as 0 --> 100.'
  if (expects('a category') || expects('`,` and a category')) return 'Write names such as [Jan, Feb, Mar].'
  if (expects('a range') || expects('an axis title'))
    return 'Write an axis as x-axis [Jan, Feb, Mar] or y-axis "Orders" 0 --> 100.'
  return commonRepair(problem) ?? 'Write each series on its own line, as in bar "Orders" [12, 18, 9].'
}

/** @throws An error with a diagnostic at the first problem Mermaid reports. */
function parseChart(source: string): ChartTree {
  const locate = locator(source)
  const code = codeOf(source)
  const { ast, model, diagnostics } = parseXyChart(source)
  const header = ast.children.find(({ type }) => type === 'Header')?.range
  const noSeries = diagnostics.find((problem) => problem.code === 'XYCHART_NO_PLOT')
  if (noSeries)
    fail(
      'E_SYNTAX', locate(header ?? noSeries.range),
      'This chart has nothing to draw.', 'Add a line such as bar [12, 18, 9].',
    )
  checkSyntax(source, code, locate, placed(diagnostics, header), repair)
  return {
    document: ast, model, axes: ast.children.filter(isAxis), plots: ast.children.filter(isPlot),
    code, header: header!, locate,
  }
}

/** @throws A positioned diagnostic at a number that is too large to draw. */
function checkNumbers({ axes, plots, locate }: ChartTree) {
  const check = (written: string, range: Range) => {
    if (Math.abs(Number(written)) > largest)
      fail('E_LIMIT', locate(range), 'This number is too large to draw.', 'Write a smaller number.')
  }
  for (const { data } of axes) if (data) for (const bound of [data.min, data.max]) check(bound, data.range)
  for (const { points } of plots) for (const { value, range } of points) check(value, range)
}

/** @throws A positioned diagnostic, from the function it returns, at a label of more than 80 characters. */
function labelReader({ code, locate }: ChartTree, ignored: Set<string>): ReadLabel {
  return (label) => {
    if (!label) return ''
    const text = label.text.trim()
    const markdown = /^`[^`]*`$/.test(text)
    const quote = label.quoted ? 1 : 0
    const tick = markdown ? 1 : 0
    const { start, end } = trimmed(code, label.range.start + quote, label.range.end - quote)
    return pictureText({
      text: text.slice(tick, text.length - tick), markdown,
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
  const categories = new Map(axes.flatMap((axis) => axis.categories ?? []).map((node) => [node.text.trim(), node]))
  return model.plots.map(({ kind, data }, index) => {
    const { name, range, points } = plots[index]
    checkCount(index + 1, limits.series, 'bars and lines', locate(range))
    if (data.length > limits.values)
      checkCount(data.length, limits.values, 'values in one series', locate(points[limits.values]?.range ?? range))
    return {
      type: kind, name: read(name),
      points: data.map(({ x, y }, i) => {
        const label = y === undefined ? '' : read(pointLabel(code, points[i]))
        const place = categories.has(x) ? read(categories.get(x)) : x
        // Mermaid accepts -0.
        return { x: place, ...(y !== undefined && { y: y || 0 }), ...(label && { label }) }
      }),
    }
  })
}

/** @throws A positioned diagnostic for a chart with more in it than Relay draws. */
function readData(tree: ChartTree, read: ReadLabel): ChartData {
  const { axes, locate } = tree
  const last = (axis: 'x' | 'y') => axes.findLast((node) => node.axis === axis)
  // A later axis with only a title keeps the names.
  const names = axes.findLast(({ axis, categories, data }) => axis === 'x' && (categories || data))?.categories
  const most = pictureTypes.xychart.limits.names
  if (names && names.length > most) checkCount(names.length, most, 'names on an axis', locate(names[most].range))
  return {
    kind: 'xychart',
    x: { title: read(last('x')?.title), ...(names && { names: names.map(read) }) },
    y: { title: read(last('y')?.title) },
    series: readSeries(tree, read),
  }
}

/** Warns about the series Mermaid places without the x axis, and those with more or fewer values than names. */
function seriesWarnings({ model, plots, locate }: ChartTree, data: ChartData): Notice[] {
  const names = seriesNames(data).map((name) => '“' + name + '”')
  const early = model.warnings.find(({ code }) => code === beforeAxis)
  const isEarly = plots.map(({ range }) => !!early?.related?.some((one) => one.range.start === range.start))
  const count = data.x.names?.length
  const uneven = plots.flatMap(({ points, range }, i): Notice[] => {
    if (count === undefined || points.length === count || isEarly[i]) return []
    const values = points.length + (points.length === 1 ? ' value' : ' values')
    const places = count + (count === 1 ? ' name' : ' names')
    return [{
      code: 'W_IGNORED', places: [locate(range)],
      message: () => names[i] + ' has ' + values + ' for ' + places + '.',
      repair: 'Give each name one value.',
    }]
  })
  if (!early) return uneven
  const placedEarly = names.filter((_, i) => isEarly[i]).join(', ').replace(/, (?=[^,]*$)/, ' and ')
  return [...uneven, {
    code: 'W_IGNORED', places: [locate(early.range)],
    message: () => 'Mermaid places ' + placedEarly + ' before it reads this axis.',
    repair: 'Put the axes above the bars and lines.',
  }]
}

/**
 * Makes every name on an axis different, because Mermaid draws two bars with the same name at one place. Each repeat
 * gets one more character that nobody sees before its end, and `adjustXyChart` takes them out of the drawing.
 */
function withDifferentNames(drawn: string, axes: XyChartAxisNode[]): string {
  const repeats = axes.flatMap(({ categories = [] }) => {
    const taken = new Set<string>()
    return categories.flatMap(({ text, quoted, range }) => {
      const written = text.trim()
      let name = written
      while (taken.has(name)) name += hiddenMark
      taken.add(name)
      if (name === written) return []
      const hidden = name.slice(written.length)
      const { start, end } = trimmed(drawn, range.start, range.end)
      // Mermaid takes this character only between quotes, and Markdown only when a backtick is last.
      const closing = quoted ? (written.endsWith('`') ? 2 : 1) : 0
      const own = drawn.slice(start, end - closing) + hidden + drawn.slice(end - closing, end)
      return { start, end, name: quoted ? own : `"${own}"` }
    })
  })
  // From the last one back, so that no place moves before it's used.
  return repeats.reduceRight((source, { start, end, name }) => source.slice(0, start) + name + source.slice(end), drawn)
}

/** Keeps the header, the axes and the series, and adds the range that makes bars start at zero. */
function drawnSource({ document, axes, code }: ChartTree, series: PictureSeries[]): string {
  const kept = document.children.filter(({ type }) => type === 'Header' || type === 'Axis' || type === 'Plot')
  const drawn = withDifferentNames(only(code, kept.map(({ range }) => range)), axes)
  const values = axes.filter(({ axis }) => axis === 'y')
  const title = values.at(-1)?.title?.range
  const line = rangeLine(series, {
    title: title ? code.slice(title.start, title.end) : '',
    range: values.findLast(({ data }) => data)?.data,
  })
  return line ? drawn + '\n' + line : drawn
}

function readXyChart(source: string): PictureGraph {
  const tree = parseChart(source)
  checkNumbers(tree)
  const { document, model, header, locate } = tree
  const ignored = new Set<string>()
  const read = labelReader(tree, ignored)
  const data = readData(tree, read)
  const others = model.warnings.filter(({ code }) => code !== beforeAxis)
  return pictureGraph({
    source, header, statements: document.children, locate, ignored, data,
    settings: readSettings('xychart', source, locate, data.series.map(({ type }) => type)),
    title: readTitle(tree, read), drawn: drawnSource(tree, data.series),
    warnings: [...seriesWarnings(tree, data), ...notices(others, locate)],
  })
}

/** XY charts. */
export const xychart: PictureReader = {
  header: /^xychart(?:-beta)?(?=[\s;]|$)/, name: 'xychart', called: 'an XY chart', admitted: true,
  read: readXyChart,
}
