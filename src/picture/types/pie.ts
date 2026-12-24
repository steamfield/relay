/** A pie: Mermaid's variables, options and limits. */
import { upTo, type PictureType } from '../type.js'

const twelve = upTo(12)
const edge = { fill: 'stroke', use: 'line', from: 'pieStrokeColor' } as const

export const pie: PictureType = {
  noun: 'pie chart',
  section: 'pie',
  variables: [
    ...twelve.map((n) => ({ name: 'pie' + n, fill: 'fill' + n, stroke: 'stroke', use: 'ground' }) as const),
    { name: 'pieStrokeColor', fill: 'stroke', use: 'line' },
    ...twelve.map((n) => ({ name: 'pieStroke' + n, ...edge })),
    { name: 'pieEmptyStrokeColor', ...edge },
    { name: 'pieOuterStrokeColor', fill: 'stroke', use: 'line' },
    { name: 'pieLegendTextColor', fill: 'heading', use: 'text', on: 'paper' },
    { name: 'pieSectionTextColor', fill: 'ink' },
    { name: 'pieTitleTextColor', fill: 'ink' },
  ],
  config: {},
  fixed: { pieOpacity: 1, pieStrokeWidth: 1.25, pieLegendStrokeWidth: 1.25, pieOuterStrokeWidth: 0 },
  options: {
    textPosition: { type: 'number', min: 0, max: 1 },
    donutHole: { type: 'number', min: 0, max: 0.9 },
    highlightSlice: { type: 'text', most: 80 },
    legendPosition: { type: 'choice', choices: ['top', 'bottom', 'left', 'right', 'center'] },
    pieStrokeWidth: { type: 'number', min: 0, max: 12, variable: true },
    pieOuterStrokeWidth: { type: 'number', min: 0, max: 12, variable: true },
  },
  limits: { slices: 24 },
}
