/** Reads and changes the tags of Mermaid's drawing of a Git graph, and crops it to what is drawn. */
import { withViewBox } from './mermaid-svg.js'

const margin = 8

/** Rounds a place to two digits, as many as Mermaid writes. */
export const rounded = (value: number) => Math.round(value * 100) / 100

/** @throws If the tag doesn't have this attribute. */
export function read(tag: string, name: string): number {
  const found = new RegExp(` ${name}="([^"]*)"`).exec(tag)
  if (!found) throw new Error(`Mermaid drew a part of a Git graph without ${name}.`)
  return Number(found[1])
}

/** Replaces whole attributes, and adds the ones that aren't there. */
export function set(tag: string, attributes: Record<string, string | number>): string {
  let written = tag
  for (const [name, value] of Object.entries(attributes)) {
    const text = ` ${name}="${typeof value === 'number' ? rounded(value) : value}"`
    const there = new RegExp(` ${name}="[^"]*"`)
    written = there.test(written) ? written.replace(there, () => text) : written.replace(/\/?>$/, (end) => text + end)
  }
  return written
}

/** Moves a tag that has no transform of its own. One that stays where it is isn't changed. */
export const movedDown = (tag: string, by: number) =>
  by ? set(tag, { transform: `translate(0,${rounded(by)})` }) : tag

/**
 * Replaces each match of a pattern.
 * @throws If anything of this class wasn't matched, because a drawing that's half corrected would be wrong.
 */
export function replaceEach(
  svg: string, pattern: RegExp, className: string, by: (parts: string[], place: number) => string,
): string {
  const expected = svg.split(`class="${className}`).length - 1
  if ([...svg.matchAll(pattern)].length !== expected)
    throw new Error(`Mermaid drew ${className} in a way Relay doesn’t know.`)
  let place = 0
  return svg.replace(pattern, (_, ...parts: string[]) => by(parts, place++))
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
export function croppedToShapes(svg: string): string {
  const corners: Point[] = []
  let group = ''
  for (const [tag, name] of svg.matchAll(/<(\/?g|line|circle|rect|polygon|path)(?= |>)[^>]*>/g)) {
    // Only the group right around a shape moves it.
    if (name === 'g' || name === '/g') group = tag
    else corners.push(...cornersOf(name, tag).map((corner) => moved(moved(corner, tag), group)))
  }
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
  const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin]
  return withViewBox(svg, {
    x: rounded(left), y: rounded(top),
    width: Math.ceil(Math.max(...xs) + margin - left), height: Math.ceil(Math.max(...ys) + margin - top),
  })
}
