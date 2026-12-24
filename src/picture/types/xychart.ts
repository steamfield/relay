/** An XY chart: Mermaid's variables, options and limits. The colors of its bars and lines are in `kinds.ts`. */
import { flag, type PictureType, type Variable } from '../type.js'

const axes = (['xAxis', 'yAxis'] as const).flatMap((axis): Variable[] => [
  { name: axis + 'TitleColor', within: 'xyChart', fill: 'muted', use: 'text', on: 'paper' },
  { name: axis + 'LabelColor', within: 'xyChart', fill: 'muted', use: 'text', on: 'paper' },
  { name: axis + 'LineColor', within: 'xyChart', fill: 'line', use: 'line' },
  { name: axis + 'TickColor', within: 'xyChart', fill: 'line', use: 'line' },
])

export const xychart: PictureType = {
  noun: 'chart',
  section: 'xyChart',
  // The colors of the series come first, and `variablesOf` adds them.
  variables: [
    ...axes,
    { name: 'backgroundColor', within: 'xyChart', fill: 'paper' },
    { name: 'titleColor', within: 'xyChart', fill: 'ink' },
    // Only a chart with one bar series has values in its bars.
    { name: 'dataLabelColor', within: 'xyChart', fill: 'on-fill1', on: 'fill1' },
    { name: 'dataLabelOutsideColor', within: 'xyChart', fill: 'ink' },
    { name: 'legendTextColor', within: 'xyChart', fill: 'heading' },
    { name: 'xyChartBarStrokeColor', fill: 'stroke' },
  ],
  config: {
    showTitle: false,
    showLegend: false,
    xAxis: { showTick: false },
    yAxis: { showTick: false, showAxisLine: false },
    // Mermaid leaves out all the names of an axis when the plot would get less than this.
    plotReservedSpacePercent: 20,
  },
  fixed: { xyChartBarStrokeWidth: 1.25, xyChartLineWidth: 2 },
  options: {
    showDataLabel: flag,
    showDataLabelOutsideBar: flag,
    chartOrientation: { type: 'choice', choices: ['vertical', 'horizontal'] },
    width: { type: 'number', min: 200, max: 2000 },
    height: { type: 'number', min: 200, max: 2000 },
  },
  limits: { series: 8, values: 60, names: 60 },
}
