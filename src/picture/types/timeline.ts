/** A timeline: Mermaid's variables, options and limits. */
import { flag, upTo, wordsOn, type PictureType } from '../type.js'

const twelve = upTo(12)

export const timeline: PictureType = {
  noun: 'timeline',
  section: 'timeline',
  variables: [
    ...twelve.map((n) => ({
      name: 'timelineSlotFill' + (n - 1), fill: 'fill' + n, use: 'area', from: 'cScale' + (n - 1),
    }) as const),
    ...twelve.map((n) => wordsOn('cScaleLabel' + (n - 1), 'fill' + n)),
    ...twelve.map((n) => ({ name: 'timelineSlotBorder' + (n - 1), fill: 'stroke' })),
    { name: 'textColor', fill: 'ink' },
    { name: 'lineColor', fill: 'line', use: 'line' },
    // Mermaid uses as many of the colors above as this has.
    { name: 'borderColorArray', fill: 'stroke', repeat: 12 },
  ],
  config: { leftMargin: 0, padding: 10 },
  fixed: {
    timelineScaleColors: false,
    timelineTintedBoxes: true,
    timelineRadius: 5,
    timelineLabelOffset: '0.5 * padding',
    timelineEventLabelShift: 0,
    strokeWidth: 1.25,
    dropShadow: 'none',
    useGradient: false,
  },
  options: { disableMulticolor: flag },
  limits: { sections: 20, periods: 40, events: 120 },
}
