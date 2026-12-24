/** Fits the tags of a Git graph to their words, and stacks those of one commit without covering each other. */
import { escape } from '../../render/ink.js'
import type { DrawnCommit } from './git-graph-commits.js'
import { read, replaceEach, rounded, set } from './git-graph-svg.js'
import { textWidth } from './mermaid-svg.js'

/** How far apart Mermaid stacks the tags of one commit, whatever their size. */
const mermaidStep = 20
/** Down, a tag starts this far to the right of its commit, and its words a little further. */
const besideCommit = { outline: 14, words: 18 }

const commitTag =
  /(<polygon class="tag-label-bkg"[^>]*>)(<circle class="tag-hole"[^>]*>)(<text class="tag-label"[^>]*>)[^<]*<\/text>/g

/** How high the outline of a tag is when its words have this size. */
export const tagHeight = (size: number) => 1.15 * size + 4

/** How far apart the tags of one commit have to be, from middle to middle. */
export const tagStep = (size: number) => Math.max(mermaidStep, tagHeight(size) + 1)

/** One tag as Mermaid drew it, and what belongs on it. */
interface Tag {
  outline: string
  hole: string
  text: string
  words: string
  /** How many tags of the same commit are nearer to it. */
  nearer: number
}

/** Widens a tag. Its outline starts with the point, and the two corners at its right are the fourth and fifth. */
function fitTag({ outline, hole, text, words }: Tag, isAcross: boolean) {
  const points = /points="([^"]*)"/.exec(outline)![1].split(' ').map((point) => point.split(',').map(Number))
  const drawn = points[3][0] - points[2][0] - (isAcross ? 8 : 4)
  const extra = textWidth(words, read(text, 'font-size')) - drawn
  const left = isAcross ? extra / 2 : 0
  const moved = points.map(([x, y], i) => [i === 3 || i === 4 ? x + extra - left : x - left, y].map(rounded).join(','))
  const middle = (points[2][0] + points[3][0]) / 2
  return {
    outline: set(outline, { points: moved.join(' ') }),
    hole: set(hole, { cx: read(hole, 'cx') - left }),
    text: isAcross ? set(text, { x: middle, 'text-anchor': 'middle' }) : text,
  }
}

/** Across, tags stand on each other above their commit. */
function stackAbove(tag: Tag): string {
  const { outline, hole, text } = fitTag(tag, true)
  const up = tag.nearer * (tagStep(read(text, 'font-size')) - mermaidStep)
  const place: Record<string, string> = up ? { transform: `translate(0,${rounded(-up)})` } : {}
  return set(outline, place) + set(hole, place) + set(text, place) + escape(tag.words) + '</text>'
}

/** Down, the first tag is level with its commit and the others are below it. */
function stackBeside(tag: Tag, commitY: number): string {
  const { outline, hole, text } = fitTag(tag, false)
  const down = rounded(commitY + tag.nearer * tagStep(read(text, 'font-size')) - read(hole, 'cy'))
  const transform = `translate(${besideCommit.outline},${down})`
  return set(outline, { transform }) + set(hole, { transform }) +
    set(text, { transform: `translate(${besideCommit.words},${down})` }) + escape(tag.words) + '</text>'
}

/**
 * Writes the words of every tag and gives each its place.
 *
 * @param commits - In the order of the drawing. Down, tags follow the `y` of their commit.
 * @throws If Mermaid drew a tag in a way Relay doesn't know.
 */
export function placeTags(svg: string, commits: Iterable<DrawnCommit>, isAcross: boolean): string {
  const all = [...commits].flatMap(({ tags, y }) =>
    tags.map((words, i) => ({ words, y, nearer: tags.length - 1 - i })))
  return replaceEach(svg, commitTag, 'tag-label-bkg', ([outline, hole, text], place) => {
    const { words, y, nearer } = all[place]
    const tag = { outline, hole, text, words, nearer }
    return isAcross ? stackAbove(tag) : stackBeside(tag, y)
  })
}
