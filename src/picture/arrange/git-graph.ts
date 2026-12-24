/** How a Git graph is drawn: across or down, with room for labels and level tags. */
import type { Picture, PictureCommit, PictureData } from '../../contract.js'
import { rowWidth } from '../../layout/type.mjs'
import type { Arrange, Arrangement } from '../arrangement.js'
import { adjustAcross, adjustDown } from './git-graph-adjust.js'

type GitGraph = Extract<PictureData, { kind: 'gitGraph' }>

/** Mermaid's distance between two commits. */
const commitGap = 50
/** Mermaid's distance between two branches across, with turned labels and with level ones. */
const branchGap = { turned: 90, level: 50 }
/** The least space between two things that must not touch. */
const clear = 4
const branchNameSize = 15
/** The size `rowWidth` measures. */
const measured = 13
/** How far the outline of a tag reaches past its words, on both sides together. */
const tagSides = 16
/** Where the first commit is, and where the box of a branch's name ends when labels are turned and when they aren't. */
const firstCommit = 10
const nameEnd = { turned: -35, level: -5 }

const header = /^(\s*(?:%%[^\n]*\n\s*)*)gitGraph(?:[^\S\n]*(LR|TB|BT))?(?:[^\S\n]*:)?/

const widthOf = (words: string, size: number) => (rowWidth(words, false) * size) / measured
const sizeOf = ({ options }: Picture, name: string) => Number(options[name] ?? measured)

/** What is written in the tags of a commit. The reader gives a copy a tag that says what it copies. */
const tagsOf = ({ tags, copies }: PictureCommit) => (copies && !tags.length ? ['Copy of ' + copies] : tags)
const labelOf = ({ id, message }: PictureCommit) => id ?? message ?? ''

/** The widths of the labels and tags above and below each commit, as wide as a reader's font can make them. */
function measure(picture: Picture, { commits }: GitGraph) {
  const hasLabels = picture.options.showCommitLabel !== false
  return commits.map((commit) => ({
    branch: commit.branch,
    label: hasLabels && labelOf(commit) ? widthOf(labelOf(commit), sizeOf(picture, 'commitLabelFontSize')) : 0,
    tag: Math.max(0, ...tagsOf(commit).map((tag) => widthOf(tag, sizeOf(picture, 'tagLabelFontSize')))),
    tags: tagsOf(commit).length,
  }))
}
type Measured = ReturnType<typeof measure>

/** Whether things centered on their commits touch the ones on the next commits, or the name of the branch. */
function areCrowded(widths: { branch: string; width: number }[], from: number, isParallel: boolean): boolean {
  const last = new Map<string, { place: number; end: number }>()
  return widths.some(({ branch, width }, i) => {
    const before = last.get(branch)
    // Commits of the same age share a place, and then only the ones on a branch are sure to be apart.
    const place = isParallel ? (before ? before.place + 1 : 0) : i
    const center = firstCommit + place * commitGap
    const starts = center - width / 2
    last.set(branch, { place, end: width ? center + width / 2 : before?.end ?? from })
    return width > 0 && starts < (before?.end ?? from) + clear
  })
}

/** How far apart two branches have to be across, so that labels end above the tags of the next branch. */
function gapAcross(picture: Picture, { branches }: GitGraph, commits: Measured): number {
  const size = sizeOf(picture, 'commitLabelFontSize')
  const above = commits.filter(({ branch }) => branch !== branches.at(-1))
  const below = commits.filter(({ branch }) => branch !== branches[0])
  const longest = Math.max(0, ...above.map(({ label }) => label))
  // Where the lowest corner of the ground behind the longest label is, turned by 45 degrees.
  const turned = Math.SQRT1_2 * (longest + 1.2 * (size - measured)) + 27
  const label = picture.options.rotateCommitLabel === false ? 16 + 1.3 * size : turned
  const tags = Math.max(0, ...below.map(({ tags }) => tags))
  // Half a commit, or the tags, which stand on each other.
  const tag = tags ? 21 + 0.6 * sizeOf(picture, 'tagLabelFontSize') + 20 * (tags - 1) : 8
  return longest ? label + tag + clear : 0
}

/** Mermaid gives the box of each branch's name this much more width, and the drawing puts half on each side. */
function nameRoom({ branches }: GitGraph): number {
  const longest = Math.max(...branches.map((name) => widthOf(name, branchNameSize)))
  return Math.max(0, Math.ceil(longest * 0.15 - 8))
}

/** Across, as its author wrote it, or nothing when labels or tags would cover each other. */
function across(picture: Picture, data: GitGraph): Arrangement | undefined {
  const { rotateCommitLabel, parallelCommits, showBranches } = picture.options
  const commits = measure(picture, data)
  const turn = rotateCommitLabel === false ? 'level' : 'turned'
  const from = showBranches === false ? -Infinity : nameEnd[turn]
  const tags = commits.map(({ branch, tag }) => ({ branch, width: tag && tag + tagSides }))
  if (areCrowded(tags, from, parallelCommits === true)) return
  const labels = commits.map(({ branch, label }) => ({ branch, width: label && label + clear }))
  if (turn === 'level' && areCrowded(labels, -Infinity, parallelCommits === true)) return
  const gap = gapAcross(picture, data, commits)
  const isWider = gap > branchGap[turn]
  // Only the boxes of the names can push branches apart.
  if (isWider && showBranches === false) return
  // Mermaid puts branches as far apart as those boxes are high, and 10 more.
  const height = isWider ? Math.ceil(gap - branchNameSize - 14) : 0
  const width = nameRoom(data)
  return {
    sizes: { fontSize: branchNameSize, gitBranchLabelPaddingX: width, gitBranchLabelPaddingY: height },
    adjust: (svg) => adjustAcross(svg, { width, height }),
  }
}

/** Down or up, where labels are at the left of their commits and tags at the right, all level. */
function down(picture: Picture, data: GitGraph, direction: string, options: Picture['options'] = {}): Arrangement {
  const width = nameRoom(data)
  return {
    options: { rotateCommitLabel: false, ...options },
    sizes: { fontSize: branchNameSize, gitBranchLabelPaddingX: width },
    source: picture.source.replace(header, `$1gitGraph ${direction}:`),
    adjust: (svg) => adjustDown(svg, { width, height: 0 }),
  }
}

/** Whether commits of the same age can be side by side: a label has to end before the tags of the branch before. */
function fitsParallel(picture: Picture, data: GitGraph): boolean {
  const commits = measure(picture, data)
  const label = Math.max(0, ...commits.map(({ label }) => label))
  const tag = Math.max(0, ...commits.map(({ tag }) => tag))
  const besideCommit = 21
  return (label && label + besideCommit) + (tag ? tag + tagSides + besideCommit : 8) + clear <= commitGap
}

export const arrangeGitGraph: Arrange = (picture, mode) => {
  const data = picture.data as GitGraph
  const inOrder = { parallelCommits: false }
  if (mode === 'phone') return [down(picture, data, 'TB', inOrder)]
  const direction = header.exec(picture.source)?.[2] ?? 'LR'
  if (direction !== 'LR')
    return [down(picture, data, direction, picture.options.parallelCommits && !fitsParallel(picture, data) ? inOrder : {})]
  const written = across(picture, data)
  return [...(written ? [written] : []), down(picture, data, 'TB', inOrder)]
}
