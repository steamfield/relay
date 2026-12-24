/** A mindmap: Mermaid's variables, options and limits. */
import { upTo, wordsOn, type PictureType } from '../type.js'

const eleven = upTo(11)

export const mindmap: PictureType = {
  noun: 'mindmap',
  section: 'mindmap',
  variables: [
    { name: 'mainBkg', fill: 'face', stroke: 'stroke', use: 'area', from: 'git0' },
    // The words of the topic in the middle.
    { name: 'nodeBorder', fill: 'on-face', stroke: 'line', use: 'text', from: 'gitBranchLabel0', on: 'face' },
    // Only the outline of the topic in the middle.
    { name: 'cScale0', fill: 'face', stroke: 'stroke' },
    ...eleven.map((n) => ({ name: 'cScale' + n, fill: 'fill' + n, stroke: 'stroke', use: 'area' }) as const),
    ...eleven.map((n) => wordsOn('cScaleLabel' + n, 'fill' + n)),
    { name: 'textColor', fill: 'ink' },
    { name: 'lineColor', fill: 'line' },
    { name: 'borderColorArray', fill: 'stroke', repeat: 1 },
  ],
  config: {},
  fixed: {
    mindmapRoundedNodes: true,
    mindmapOutlinedNodes: true,
    mindmapBorderEdges: true,
    mindmapTintedNodes: false,
    mindmapRootFontWeight: 600,
    strokeWidth: 1.25,
    radius: 5,
    dropShadow: 'none',
    useGradient: false,
  },
  options: {
    colorBy: { type: 'choice', choices: ['branch', 'depth'] },
    maxNodeWidth: { type: 'number', min: 120, max: 400 },
  },
  limits: { topics: 60 },
}
