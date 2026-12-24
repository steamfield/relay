/** Corrects what Mermaid drew of a Git graph: level tags, names in the middle of their boxes, and nothing cut off. */
import { rowWidth } from '../../layout/type.mjs'

/** What the boxes of the branch names were given on top of their own size. */
export interface Padding {
  width: number
  height: number
}

const margin = 8
/** The size `rowWidth` measures. */
const measured = 13
/** Down, a tag starts this far to the right of its commit, and its words a little further. */
const levelTag = 'translate(14,10)'
const levelTagWords = 'translate(18,10)'

const branchName = /(<rect class="branchLabelBkg [^>]*>)(<g class="branchLabel">.*?<\/g>)/gs
const commitLabel =
  /(<g data-id="[^"]*"[^>]*>)(<rect class="commit-label-bkg"[^>]*>)(<text class="commit-label"[^>]*>)([^<]*)<\/text><\/g>/g
/** An empty tag has a text element that closes itself. */
const commitTag =
  /(<polygon class="tag-label-bkg"[^>]*>)(<circle class="tag-hole"[^>]*>)(<text class="tag-label"[^>]*>)(?:(?<=\/>)|([^<]*)<\/text>)/g

const rounded = (value: number) => String(Math.round(value * 100) / 100)

function read(tag: string, name: string): number {
  const found = new RegExp(` ${name}="([^"]*)"`).exec(tag)
  if (!found) throw new Error(`Mermaid drew a part of a Git graph without ${name}.`)
  return Number(found[1])
}

/** Replaces whole attributes, and adds the ones that aren't there. */
function set(tag: string, attributes: Record<string, string | number>): string {
  let written = tag
  for (const [name, value] of Object.entries(attributes)) {
    const text = ` ${name}="${typeof value === 'number' ? rounded(value) : value}"`
    const there = new RegExp(` ${name}="[^"]*"`)
    written = there.test(written) ? written.replace(there, () => text) : written.replace(/\/?>$/, (end) => text + end)
  }
  return written
}

/**
 * Replaces each match of a pattern.
 * @throws If anything of this class wasn't matched, because a drawing that's half corrected would be wrong.
 */
function replaceEach(svg: string, pattern: RegExp, className: string, by: (...parts: string[]) => string): string {
  const expected = svg.split(`class="${className}`).length - 1
  if ([...svg.matchAll(pattern)].length !== expected)
    throw new Error(`Mermaid drew ${className} in a way Relay doesn’t know.`)
  return svg.replace(pattern, (_, ...parts: string[]) => by(...parts))
}

/** A page shows every blank in a text element, and a message can have line breaks. */
const seen = (written = '') => written.replace(/\s+/g, ' ').trim()

const characters: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }

/** How wide words can be in a reader's font. Mermaid measures with a narrower one. */
function widest(words: string, text: string): number {
  const plain = words.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => characters[name])
  return (rowWidth(plain, false) * read(text, 'font-size')) / measured
}

/** Gives the box of a branch's name its own height back, and puts the name in the middle. */
function centerName(box: string, name: string, padding: Padding, isAcross: boolean): string {
  const x = read(box, 'x') - padding.width / (isAcross ? 1 : 2)
  const middle = x + read(box, 'width') / 2
  const placed = set(box, {
    x, y: read(box, 'y') + padding.height / 2, height: read(box, 'height') - padding.height,
  })
  // A name with a line break has a tspan for each line.
  const words = name.replace(/<(?:text|tspan)[^>]*>/g, (tag) =>
    / x="/.test(tag) ? set(tag, { x: middle, ...(tag.startsWith('<text') && { 'text-anchor': 'middle' }) }) : tag)
  return placed + words
}

/** Widens the ground of a label away from its commit, or on both sides of one that is level under it. */
function fitLabel([group, ground, text, written]: string[], isAcross: boolean): string {
  // The reader ends an ID that is taken with blanks, and one with nothing else is for a commit without a label.
  const words = seen(written)
  if (!words) return ''
  const drawn = read(ground, 'width') - 4
  const width = widest(words, text)
  const isCentered = isAcross && !group.includes('rotate(')
  const x = read(ground, 'x') - (width - drawn) / (isCentered ? 2 : 1) + (isAcross ? 0 : 3)
  const end = read(text, 'x') + drawn / (isCentered ? 2 : 1)
  return group + set(ground, { x, width: width + 4 }) +
    set(text, { x: end, 'text-anchor': isCentered ? 'middle' : 'end' }) + words + '</text></g>'
}

/** Widens a tag. Its outline starts with the point, and the two corners at its right are the fourth and fifth. */
function fitTag([outline, hole, text, written]: string[], isAcross: boolean): string {
  const words = seen(written)
  if (!words) return ''
  const points = /points="([^"]*)"/.exec(outline)![1].split(' ').map((point) => point.split(',').map(Number))
  const drawn = points[3][0] - points[2][0] - (isAcross ? 8 : 4)
  const extra = widest(words, text) - drawn
  const left = isAcross ? extra / 2 : 0
  const moved = points.map(([x, y], i) => [i === 3 || i === 4 ? x + extra - left : x - left, y].map(rounded).join(','))
  const middle = (points[2][0] + points[3][0]) / 2
  const level: Record<string, string> = isAcross ? {} : { transform: levelTag }
  return set(outline, { points: moved.join(' '), ...level }) +
    set(hole, { cx: read(hole, 'cx') - left, ...level }) +
    set(text, isAcross ? { x: middle, 'text-anchor': 'middle' } : { transform: levelTagWords }) + words + '</text>'
}

type Point = [x: number, y: number]

/** The corners of one shape, before it's moved. A curve in an arrow stays between its ends. */
function cornersOf(name: string, tag: string): Point[] {
  const at = (attribute: string) => read(tag, attribute)
  if (name === 'line') return [[at('x1'), at('y1')], [at('x2'), at('y2')]]
  if (name === 'circle') {
    const [x, y, r] = [at('cx'), at('cy'), at('r')]
    return [[x - r, y - r], [x + r, y + r]]
  }
  if (name === 'rect') {
    const [x, y, right, bottom] = [at('x'), at('y'), at('x') + at('width'), at('y') + at('height')]
    return [[x, y], [right, y], [right, bottom], [x, bottom]]
  }
  const written = / (?:points|d)="([^"]*)"/.exec(tag)![1]
  return [...written.matchAll(/(-?[\d.]+),(-?[\d.]+)(?=[ MLA]|$)/g)].map(([, x, y]) => [Number(x), Number(y)])
}

const transform = /transform="(?:translate\(([-\d.]+),([-\d.]+)\))? ?(?:rotate\(([-\d.]+),([-\d.]+),([-\d.]+)\))?"/

function moved([x, y]: Point, tag: string): Point {
  const [, dx = 0, dy = 0, angle = 0, cx = 0, cy = 0] = (transform.exec(tag) ?? []).map((value) => Number(value ?? 0))
  const turn = (angle * Math.PI) / 180
  const [fromX, fromY] = [x - cx, y - cy]
  return [
    cx + fromX * Math.cos(turn) - fromY * Math.sin(turn) + dx, cy + fromX * Math.sin(turn) + fromY * Math.cos(turn) + dy,
  ]
}

/** Makes the view box end a little outside of everything that is drawn. All words are inside a shape. */
function withViewBox(svg: string): string {
  const corners: Point[] = []
  let group = ''
  for (const [tag, name] of svg.matchAll(/<(\/?g|line|circle|rect|polygon|path)(?= |>)[^>]*>/g)) {
    // Only the group of a label moves what is in it, and there is no other group in that one.
    if (name === 'g' || name === '/g') group = tag
    else corners.push(...cornersOf(name, tag).map((corner) => moved(moved(corner, tag), group)))
  }
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
  const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin]
  const size = [Math.max(...xs) + margin - left, Math.max(...ys) + margin - top]
  const viewBox = [...[left, top].map(rounded), ...size.map(Math.ceil)].join(' ')
  if (!svg.includes('viewBox="')) throw new Error('Mermaid drew a Git graph without a view box.')
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`)
}

function adjusted(svg: string, padding: Padding, isAcross: boolean): string {
  const named = replaceEach(svg, branchName, 'branchLabelBkg', (box, name) => centerName(box, name, padding, isAcross))
  const labelled = replaceEach(named, commitLabel, 'commit-label-bkg', (...parts) => fitLabel(parts, isAcross))
  return withViewBox(replaceEach(labelled, commitTag, 'tag-label-bkg', (...parts) => fitTag(parts, isAcross)))
}

/** @throws If Mermaid drew a part of the graph in a way Relay doesn't know. */
export const adjustAcross = (svg: string, padding: Padding) => adjusted(svg, padding, true)

/** @throws If Mermaid drew a part of the graph in a way Relay doesn't know. */
export const adjustDown = (svg: string, padding: Padding) => adjusted(svg, padding, false)
