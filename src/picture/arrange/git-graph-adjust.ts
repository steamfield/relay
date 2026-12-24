/** Writes the words on Mermaid's drawing of a Git graph and corrects their places, with nothing covered or cut off. */
import { escape } from '../../render/ink.js'
import { findCommits, type CommitWords, type DrawnCommit } from './git-graph-commits.js'
import { moveRows, roomForTags, type Shift } from './git-graph-rows.js'
import { croppedToShapes, movedDown, read, replaceEach, rounded, set } from './git-graph-svg.js'
import { placeTags } from './git-graph-tags.js'
import { textWidth } from './mermaid-svg.js'

/** What the boxes of the branch names were given on top of their own size. */
export interface Padding {
  width: number
  height: number
}

const branchName = /(<rect class="branchLabelBkg [^>]*>)(<g class="branchLabel">)(.*?<\/g>)/gs
const commitLabel =
  /(<g data-id="([^"]*)"[^>]*>)(<rect class="commit-label-bkg"[^>]*>)(<text class="commit-label"[^>]*>)[^<]*<\/text><\/g>/g
const turned = / transform="translate\(([-\d.]+),([-\d.]+)\) (rotate\([^)]*\))"/
/** How far Mermaid moves a turned label for each pixel of its width, so that it ends at its commit. */
const turnedDrift = { x: -9.5 / 25, y: 8.5 / 25 }

const still: Shift = () => 0

/** Gives the box of a branch's name its own height back, and puts the name in the middle. */
function centerName([box, group, name]: string[], padding: Padding, isAcross: boolean, shift: Shift): string {
  const x = read(box, 'x') - padding.width / (isAcross ? 1 : 2)
  const middle = x + read(box, 'width') / 2
  const down = shift(read(box, 'y'))
  const placed = set(box, {
    x, y: read(box, 'y') + padding.height / 2 + down, height: read(box, 'height') - padding.height,
  })
  // A name with a line break has a tspan for each line.
  const words = name.replace(/<(?:text|tspan)[^>]*>/g, (tag) =>
    / x="/.test(tag) ? set(tag, { x: middle, ...(tag.startsWith('<text') && { 'text-anchor': 'middle' }) }) : tag)
  return placed + movedDown(group, down) + words
}

/** Moves the group of a turned label to where Mermaid puts one that is this much wider. */
function widened(group: string, extra: number): string {
  const found = turned.exec(group)
  if (!found) return group
  const [, dx, dy, rotation] = found
  const x = rounded(Number(dx) + extra * turnedDrift.x)
  const y = rounded(Number(dy) + extra * turnedDrift.y)
  return set(group, { transform: `translate(${x},${y}) ${rotation}` })
}

/** Across, a label is as far to the left of its commit as to the right, and it can be turned after that. */
function labelAcross([group, , ground, text]: string[], words: string): string {
  const extra = textWidth(words, read(text, 'font-size')) - (read(ground, 'width') - 4)
  const isTurned = turned.test(group)
  const x = read(ground, 'x') - extra / 2
  const width = read(ground, 'width') + extra
  // A font narrower than the ground leaves its space at the far end of a turned label.
  const place = isTurned ? { x: x + width - 2, 'text-anchor': 'end' } : { x: x + width / 2, 'text-anchor': 'middle' }
  return widened(group, extra) + set(ground, { x, width }) + set(text, place) + escape(words) + '</text></g>'
}

/** Down, a label ends beside its commit. */
function labelBeside([group, , ground, text]: string[], words: string, down: number): string {
  const drawn = read(ground, 'width') - 4
  const width = textWidth(words, read(text, 'font-size'))
  return movedDown(group, down) + set(ground, { x: read(ground, 'x') - (width - drawn) + 3, width: width + 4 }) +
    set(text, { x: read(text, 'x') + drawn, 'text-anchor': 'end' }) + escape(words) + '</text></g>'
}

/** @throws If Mermaid drew a label for something that isn't a commit. */
function labelOn(parts: string[], commits: ReadonlyMap<string, DrawnCommit>, isAcross: boolean, shift: Shift): string {
  const commit = commits.get(parts[1])
  if (!commit) throw new Error('Mermaid drew a label without a commit in a Git graph.')
  // The ground of an empty label would cover a line.
  if (!commit.label) return ''
  return isAcross ? labelAcross(parts, commit.label) : labelBeside(parts, commit.label, shift(commit.y))
}

function adjusted(svg: string, padding: Padding, drawn: Map<string, DrawnCommit>, shift?: Shift): string {
  const isAcross = !shift
  const by = shift ?? still
  const moved = shift ? moveRows(svg, shift) : svg
  const named = replaceEach(moved, branchName, 'branchLabelBkg', (parts) => centerName(parts, padding, isAcross, by))
  const labelled = replaceEach(named, commitLabel, 'commit-label-bkg', (parts) => labelOn(parts, drawn, isAcross, by))
  const commits = [...drawn.values()].map((commit) => ({ ...commit, y: commit.y + by(commit.y) }))
  return croppedToShapes(placeTags(labelled, commits, isAcross))
}

/** @throws If Mermaid drew a part of the graph in a way Relay doesn't know. */
export const adjustAcross = (svg: string, padding: Padding, commits: readonly CommitWords[]) =>
  adjusted(svg, padding, findCommits(svg, commits))

/**
 * @param tagSize - The size of the words on the tags.
 * @throws If Mermaid drew a part of the graph in a way Relay doesn't know.
 */
export function adjustDown(svg: string, padding: Padding, commits: readonly CommitWords[], tagSize: number) {
  const drawn = findCommits(svg, commits)
  const names = [...svg.matchAll(branchName)].map(([, box]) => read(box, 'y'))
  return adjusted(svg, padding, drawn, roomForTags(drawn.values(), tagSize, Math.min(Infinity, ...names)))
}
