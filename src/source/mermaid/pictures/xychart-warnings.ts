/** Warns about an XY chart that is drawn in another way than its author may expect. */
import type { XyChartPlotNode } from '@mermaid-js/diagram-xychart/language'
import type { PictureSeries } from '../../../contract.js'
import { seriesNames } from '../../../picture/series-names.js'
import { counted, joined } from '../../../sentences.js'
import type { Notice } from '../../notices.js'
import { valuesOutside } from './xychart-range.js'
import { beforeAxis, type ChartData, type ChartTree } from './xychart-tree.js'

/** Warns about values outside the range of their axis, which Relay makes longer. */
export function rangeWarnings({ axes, locate }: ChartTree, series: PictureSeries[]): Notice[] {
  const data = axes.findLast((node) => node.axis === 'y' && node.data)?.data
  const [first] = data ? valuesOutside(series, data) : []
  if (!data || first === undefined) return []
  return [{
    code: 'W_IGNORED', places: [locate(data.range)],
    message: () => 'The value ' + first + ' is outside this axis, so Relay makes the axis longer.',
    repair: 'Write a range with every value in it.',
  }]
}

/** Warns about the series Mermaid places without the x axis, and those with more or fewer values than names. */
export function seriesWarnings({ warnings, plots, locate }: ChartTree, data: ChartData): Notice[] {
  const names = seriesNames(data).map((name) => '“' + name + '”')
  const early = warnings.find(({ code }) => code === beforeAxis)
  const count = data.x.names?.length
  const uneven = plots.flatMap(({ points, range }, i): Notice[] => {
    if (count === undefined || points.length === count) return []
    return [{
      code: 'W_IGNORED', places: [locate(range)],
      message: () => names[i] + ' has ' + counted(points.length, 'value') + ' for ' + counted(count, 'name') + '.',
      repair: 'Give each name one value.',
    }]
  })
  if (!early) return uneven
  const isEarly = ({ range }: XyChartPlotNode) => early.related?.some((one) => one.range.start === range.start)
  const placedEarly = names.filter((_, i) => isEarly(plots[i]))
  return [...uneven, {
    code: 'W_IGNORED', places: [locate(early.range)],
    message: () => 'Mermaid places ' + joined(placedEarly) + ' before it reads this axis.',
    repair: 'Put the axes above the bars and lines.',
  }]
}
