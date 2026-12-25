/** An XY chart: Mermaid's variables, options and limits. The colors of its bars and lines are in `kinds.ts`. */
import { flag, type PictureType, type Variable } from '../type.js'

const axes = (['xAxis', 'yAxis'] as const).flatMap((axis): Variable[] => [
  { name: axis + 'TitleColor', within: 'xyChart', fill: 'heading', use: 'text', on: 'paper' },
  { name: axis + 'LabelColor', within: 'xyChart', fill: axis === 'xAxis' ? 'heading' : 'muted', use: 'text', on: 'paper' },
  { name: axis + 'LineColor', within: 'xyChart', fill: 'stroke', use: 'line' },
  { name: axis + 'TickColor', within: 'xyChart', fill: 'stroke', use: 'line' },
])

/** The settings and limits of an XY chart. */
export const xychart: PictureType = {
  noun: 'chart',
  section: 'xyChart',
  variables: axes,
  config: {},
  fixed: {},
  options: {
    showDataLabel: flag,
    showDataLabelOutsideBar: flag,
    chartOrientation: { type: 'choice', choices: ['vertical', 'horizontal'] },
    width: { type: 'number', min: 200, max: 2000 },
    height: { type: 'number', min: 200, max: 2000 },
  },
  limits: { series: 8, values: 60, names: 60 },
}
