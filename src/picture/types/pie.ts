/** A pie: Mermaid's variables, options and limits. */
import { upTo, type PictureType } from '../type.js'

const twelve = upTo(12)

/** The colors, settings and slice limit of a pie. */
export const pie: PictureType = {
  noun: 'pie chart',
  variables: [
    ...twelve.map((n) => ({ name: 'pie' + n, fill: 'fill' + n, use: 'ground' }) as const),
    { name: 'pieStrokeColor', fill: 'stroke', use: 'line' },
    { name: 'pieOuterStrokeColor', fill: 'stroke', use: 'line' },
    { name: 'pieLegendTextColor', fill: 'heading', use: 'text', on: 'paper' },
  ],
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
