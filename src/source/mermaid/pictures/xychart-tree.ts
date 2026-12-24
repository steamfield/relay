/** Parses an XY chart with Mermaid, and refuses one Relay can't draw. */
import {
  parseXyChart, type XyChartAxisNode, type XyChartDocument, type XyChartPlotNode, type XyChartStatementNode,
} from '@mermaid-js/diagram-xychart/language'
import type { PictureData } from '../../../contract.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate, type Range } from '../parse.js'
import { commonRepair, type Problem } from '../repairs.js'
import { only, placed } from './graph.js'
import { axesFirst, checkAxes } from './xychart-axes.js'

/** What Relay keeps of an XY chart. */
export type ChartData = Extract<PictureData, { kind: 'xychart' }>
type XyChart = ReturnType<typeof parseXyChart>['model']

/** An XY chart Mermaid accepted. */
export interface ChartTree {
  document: XyChartDocument
  warnings: XyChart['warnings']
  /** Where the values are, with every axis above the bars and lines. */
  model: XyChart
  /** The header, the axes and the series that `model` was read from, and the axes in it. */
  drawn: string
  drawnAxes: XyChartAxisNode[]
  axes: XyChartAxisNode[]
  /** In the order of `model.plots`. */
  plots: XyChartPlotNode[]
  /** The source with front matter, directives and comments blanked. */
  code: string
  header: Range
  locate: Locate
}

/** Mermaid draws every larger number as this one. */
const largest = 1e300
/** Mermaid's code for a series above the x axis. */
export const beforeAxis = 'XYCHART_PLOT_BEFORE_AXIS'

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
export function parseChart(source: string): ChartTree {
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
  const axes = ast.children.filter(isAxis)
  checkAxes(axes, locate)
  const kept = ast.children.filter((node) => node.type === 'Header' || isAxis(node) || isPlot(node))
  const drawn = only(code, kept.map(({ range }) => range))
  const chart = {
    document: ast, warnings: model.warnings, axes, plots: ast.children.filter(isPlot), code, header: header!, locate,
  }
  if (!model.warnings.some((warning) => warning.code === beforeAxis)) return { ...chart, model, drawn, drawnAxes: axes }
  const sorted = axesFirst(drawn, ast)
  const again = parseXyChart(sorted)
  return { ...chart, model: again.model, drawn: sorted, drawnAxes: again.ast.children.filter(isAxis) }
}

/** @throws A positioned diagnostic at a number that is too large to draw. */
export function checkNumbers({ axes, plots, locate }: ChartTree) {
  const check = (written: string, range: Range) => {
    if (Math.abs(Number(written)) > largest)
      fail('E_LIMIT', locate(range), 'This number is too large to draw.', 'Write a smaller number.')
  }
  for (const { data } of axes) if (data) for (const bound of [data.min, data.max]) check(bound, data.range)
  for (const { points } of plots) for (const { value, range } of points) check(value, range)
}

/** The x axis that says where values are. A later one with only a title doesn't. */
export const placesAxis = (axes: XyChartAxisNode[]) =>
  axes.findLast(({ axis, categories, data }) => axis === 'x' && (categories || data))
