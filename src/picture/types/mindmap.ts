/** A mindmap: Mermaid's variables, options and limits. */
import { upTo, wordsOn, type PictureType } from '../type.js'

const eleven = upTo(11)

/** The colors, settings and topic limit of a mindmap. */
export const mindmap: PictureType = {
  noun: 'mindmap',
  section: 'mindmap',
  variables: [
    { name: 'git0', fill: 'fill1', use: 'area' },
    wordsOn('gitBranchLabel0', 'fill1'),
    ...eleven.map(n => ({ name: 'cScale' + n, fill: 'fill' + (n + 1), use: 'area' }) as const),
    ...eleven.map(n => wordsOn('cScaleLabel' + n, 'fill' + (n + 1))),
  ],
  config: {},
  fixed: {},
  options: {
    colorBy: { type: 'choice', choices: ['branch', 'depth'] },
    maxNodeWidth: { type: 'number', min: 120, max: 400 },
  },
  limits: { topics: 60 },
}
