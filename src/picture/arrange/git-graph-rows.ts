/** Moves the commits of a Git graph that goes down or up apart where their tags need more room. */
import type { DrawnCommit } from './git-graph-commits.js'
import { movedDown, read, replaceEach, rounded, set } from './git-graph-svg.js'
import { tagHeight, tagStep } from './git-graph-tags.js'

/** How far the label of a commit reaches above its middle. */
const labelTop = 12
/** The least space between the last tag of a commit and what is under it. */
const clear = 4
/** Half the distance between two commits. Arrows turn nearer to a commit than this, so between are only straight lines. */
const halfRow = 25

/** Returns how much further down something has to be that Mermaid drew at `y`. */
export type Shift = (y: number) => number

/** How far what belongs to a commit reaches below its middle. */
const depthOf = ({ tags }: DrawnCommit, size: number) =>
  tags.length ? (tags.length - 1) * tagStep(size) + tagHeight(size) / 2 : 0

/**
 * Works out how far each commit has to move so that no tag covers what is under it.
 *
 * @param size - Of the words on the tags.
 * @param namesTop - Where the names of the branches start when they are under the commits.
 */
export function roomForTags(commits: Iterable<DrawnCommit>, size: number, namesTop: number): Shift {
  const rows = [...Map.groupBy(commits, ({ y }) => y)].sort(([one], [other]) => one - other)
  const above = Math.max(labelTop, tagHeight(size) / 2)
  const gaps = rows.map(([y, row], i) => {
    const under = rows[i + 1]?.[0] ?? Infinity
    const end = y + Math.max(...row.map((commit) => depthOf(commit, size))) + clear
    const missing = Math.max(end + above - under, namesTop > y ? end - namesTop : 0, 0)
    return { from: y + halfRow, missing }
  })
  return (y) => gaps.reduce((sum, { from, missing }) => (y > from ? sum + missing : sum), 0)
}

/** Moves the lines, the arrows and the dots. Labels, tags and names move with their commit in their own modules. */
export function moveRows(svg: string, shift: Shift): string {
  const lines = replaceEach(svg, /(<line class="branch [^>]*>)/g, 'branch ', ([line]) =>
    set(line, { y1: read(line, 'y1') + shift(read(line, 'y1')), y2: read(line, 'y2') + shift(read(line, 'y2')) }))
  // The radii of a curve end with a space, and a place ends with the next command.
  const arrows = replaceEach(lines, /(<path class="arrow [^>]*>)/g, 'arrow ', ([arrow]) =>
    arrow.replace(/ d="[^"]*"/, (path) => path.replace(/([-\d.]+),([-\d.]+)(?=[MLA"])/g, (_, x: string, y: string) =>
      `${x},${rounded(Number(y) + shift(Number(y)))}`)))
  return replaceEach(arrows, /(<g class="commit-bullet [^>]*>)(<(?:circle|rect) [^>]*>)/g, 'commit-bullet ',
    ([group, shape]) => {
      const y = shape.startsWith('<circle') ? read(shape, 'cy') : read(shape, 'y')
      return movedDown(group, shift(y)) + shape
    })
}
