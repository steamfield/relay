/** A Git graph: Mermaid's variables, options and limits. */
import { flag, upTo, wordsOn, type PictureType } from '../type.js'

const eight = upTo(8)

export const gitGraph: PictureType = {
  noun: 'Git graph',
  section: 'gitGraph',
  variables: [
    ...eight.map((n) => ({ name: 'git' + (n - 1), fill: 'line' + n, use: 'line' }) as const),
    ...eight.map((n) => wordsOn('gitBranchLabel' + (n - 1), 'line' + n)),
    // The square around a highlighted commit.
    ...eight.map((n) => ({ name: 'gitInv' + (n - 1), fill: 'paper', stroke: 'line' + n })),
    { name: 'commitLabelBackground', fill: 'paper', use: 'area' },
    { name: 'commitLabelColor', fill: 'ink', use: 'text', on: 'paper' },
    { name: 'tagLabelBackground', fill: 'tint', use: 'area' },
    { name: 'tagLabelColor', fill: 'ink', use: 'text', on: 'tint' },
    { name: 'tagLabelBorder', fill: 'stroke', use: 'line' },
    { name: 'primaryColor', fill: 'paper' },
    { name: 'mainBkg', fill: 'paper' },
    { name: 'gitCherryPickInk', fill: 'paper' },
    { name: 'nodeBorder', fill: 'stroke' },
    { name: 'textColor', fill: 'ink' },
    { name: 'lineColor', fill: 'border' },
    { name: 'commitLineColor', fill: 'border' },
  ],
  config: {},
  fixed: {
    gitNodeColors: false,
    gitPaletteColors: true,
    gitCommitRadius: 8,
    gitArrowWidth: 3,
    gitMergeRadius: 4,
    gitHighlightInnerSize: 9,
    gitReverseCrossSize: 4,
    gitBranchLabelRadius: 4,
    commitLabelFontSize: 13,
    tagLabelFontSize: 13,
    strokeWidth: 1.25,
    dropShadow: 'none',
    useGradient: false,
  },
  options: {
    showBranches: flag,
    showCommitLabel: flag,
    rotateCommitLabel: flag,
    parallelCommits: flag,
    mainBranchName: { type: 'text', most: 80 },
    mainBranchOrder: { type: 'number', min: 0, max: 100 },
    commitLabelFontSize: { type: 'number', min: 12, max: 24, variable: true },
    tagLabelFontSize: { type: 'number', min: 12, max: 24, variable: true },
  },
  limits: { commits: 100, branches: 12 },
}
