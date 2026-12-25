/** A Git graph: Mermaid's variables, options and limits. */
import { flag, upTo, wordsOn, type PictureType } from '../type.js'

const eight = upTo(8)

/** Settings, colors and limits for a Git history. */
export const gitGraph: PictureType = {
  noun: 'Git graph',
  section: 'gitGraph',
  variables: [
    ...eight.map((n) => ({ name: 'git' + (n - 1), fill: 'fill' + n, use: 'area' }) as const),
    ...eight.map((n) => wordsOn('gitBranchLabel' + (n - 1), 'fill' + n)),
    { name: 'commitLabelBackground', fill: 'paper', use: 'area' },
    { name: 'commitLabelColor', fill: 'ink', use: 'text', on: 'paper' },
    { name: 'tagLabelBackground', fill: 'tint', use: 'area' },
    { name: 'tagLabelColor', fill: 'ink', use: 'text', on: 'tint' },
    { name: 'tagLabelBorder', fill: 'stroke', use: 'line' },
  ],
  config: {},
  fixed: {},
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
