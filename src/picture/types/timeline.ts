/** A timeline: the colors its author can set, its options and limits. */
import { flag, upTo, wordsOn, type PictureType } from '../type.js'

const twelve = upTo(12)

export const timeline: PictureType = {
  noun: 'timeline',
  section: 'timeline',
  variables: [
    ...twelve.map(n => ({ name: 'cScale' + (n - 1), fill: 'fill' + n, use: 'area' }) as const),
    ...twelve.map(n => wordsOn('cScaleLabel' + (n - 1), 'fill' + n)),
    { name: 'lineColor', fill: 'stroke', use: 'line' },
  ],
  config: {},
  fixed: {},
  options: { disableMulticolor: flag },
  limits: { sections: 20, periods: 40, events: 120 },
}
