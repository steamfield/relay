/**
 * Press's print: a job's color as dots under heavy lines, as in a newspaper.
 *
 * A row of dots is one dashed line with round caps and no length to its dashes. It starts and ends inside the
 * shape, so nothing has to be cut, and the drawing needs no pattern, clip or ID.
 */
import { fill, fillAndStroke, stroke, type Color } from '../plates.js'
import type { ChartLayer, Ground, Print, Shape } from '../print.js'
import { mixed } from './shades.js'

type Point = [x: number, y: number]
type Span = [from: number, to: number]
type Box = Shape['box']
/** The radius of the dot at a place, which goes from 0 to 1 each way across the box. 0 leaves it out. */
type Radius = (across: number, down: number) => number

/**
 * From one dot to the next in a row, and the radius of a dot. Rows are half of that distance apart and every second
 * one is moved, as in print. The distances are even numbers, so places are whole ones and a file stays small.
 */
interface Screen {
  pitch: number
  radius: Radius
}
const even: Screen = { pitch: 6, radius: () => 1.6 }
/** A pie has long rows of dots that all differ, so larger dots save the most there. */
const coarse: Screen = { pitch: 8, radius: () => 2.1 }
/** A group's dots are behind lines and words, so they are small and further apart. */
const ground: Screen = { pitch: 8, radius: () => 1.1 }
/** Only a few pixels of a moved print show, so its dots are fine enough for two rows of them. */
const fine: Screen = { pitch: 4, radius: () => 1.3 }
/** Straight pieces that stand for one curve. */
const pieces = 12
/** How much of a chart's color is in the flat fill under its dots. */
const pale = 0.5
/** How much of a ground's color is in its dots. The rest is ink, or pale dots would fade into the paper. */
const tinted = 0.92
/** An inner outline is thinner than the outer one, or the two would close the gap between them. */
const innerLine = 1.5

/** The dots of a part at rest, from none at the top left to nearly touching at the bottom right. */
const growing: Screen = {
  pitch: 6,
  radius: (across, down) => {
    const wanted = (across * 0.75 + down * 0.4 - 0.25) * 2.6
    // Four sizes look like a slope, and each one more is another path in the file.
    return wanted < 0.4 ? 0 : Math.min(2.1, Math.ceil((wanted - 0.4) / 0.5) * 0.5 + 0.2)
  },
}

const place = (value: number) => Number(value.toFixed(1))

/** Reads the value of an attribute that Relay wrote. */
const attribute = (markup: string, name: string) => new RegExp(`(?:^| )${name}="([^"]*)"`).exec(markup)?.[1]

/** Follows a curve with one or two control points. */
function curve(from: Point, controls: Point[], to: Point): Point[] {
  const [first, second = first] = controls
  const quadratic = controls.length === 1
  return Array.from({ length: pieces }, (_, i) => {
    const t = (i + 1) / pieces, u = 1 - t
    const weights = quadratic ? [u * u, 2 * u * t, 0, t * t] : [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]
    const along = (axis: 0 | 1) =>
      weights[0] * from[axis] + weights[1] * first[axis] + weights[2] * second[axis] + weights[3] * to[axis]
    return [along(0), along(1)] as Point
  })
}

/** Follows an arc of at most half a circle, which is all Relay writes. */
function arc(from: Point, radius: number, clockwise: boolean, to: Point): Point[] {
  const [dx, dy] = [(to[0] - from[0]) / 2, (to[1] - from[1]) / 2]
  const half = Math.hypot(dx, dy)
  if (!half) return []
  const away = Math.sqrt(Math.max(0, radius ** 2 - half ** 2)) / half * (clockwise ? 1 : -1)
  const [cx, cy] = [from[0] + dx - dy * away, from[1] + dy + dx * away]
  const start = Math.atan2(from[1] - cy, from[0] - cx)
  const turn = 2 * Math.asin(Math.min(1, half / radius)) * (clockwise ? 1 : -1)
  return Array.from({ length: pieces }, (_, i) => {
    const angle = start + turn * (i + 1) / pieces
    return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)] as Point
  })
}

/** Turns a closed path into the corners of its outlines. */
function outlinesOf(d: string): Point[][] {
  const outlines: Point[][] = []
  let at: Point = [0, 0]
  for (const [, letter, written] of d.matchAll(/([a-z])([^a-z]*)/gi)) {
    const numbers = [...written.matchAll(/-?[\d.]+(?:e-?\d+)?/g)].map(Number)
    const command = letter.toUpperCase()
    const [ox, oy] = letter === command ? [0, 0] : at
    const points: Point[] = []
    if (command === 'H') points.push([ox + numbers[0], at[1]])
    else if (command === 'V') points.push([at[0], oy + numbers[0]])
    else for (let i = command === 'A' ? 5 : 0; i + 1 < numbers.length; i += 2)
      points.push([ox + numbers[i], oy + numbers[i + 1]])
    const next = points.at(-1)
    if (!next) continue
    if (command === 'M') outlines.push([])
    const drawn = command === 'A' ? arc(at, numbers[0], numbers[4] === 1, next)
      : command === 'Q' || command === 'C' ? curve(at, points.slice(0, -1), next) : points
    outlines.at(-1)!.push(...drawn)
    at = next
  }
  return outlines
}

const loop = (cx: number, cy: number, r: number): Point[] => {
  const left: Point = [cx - r, cy], right: Point = [cx + r, cy]
  return [...arc(left, r, true, right), ...arc(right, r, true, left)]
}

function rounded({ x, y, w, h }: Box, radius: number): Point[] {
  const r = Math.min(radius, w / 2, h / 2)
  const [right, bottom] = [x + w, y + h]
  if (!r) return [[x, y], [right, y], [right, bottom], [x, bottom]]
  const corner = (from: Point, to: Point): Point[] => [from, ...arc(from, r, true, to)]
  return [
    ...corner([x, y + r], [x + r, y]), ...corner([right - r, y], [right, y + r]),
    ...corner([right, bottom - r], [right - r, bottom]), ...corner([x + r, bottom], [x, bottom - r]),
  ]
}

/** Finds the outlines of a shape from the attributes that place it. */
function outlinesIn(geometry: (name: string) => string | undefined): Point[][] {
  const d = geometry('d')
  if (d) return outlinesOf(d)
  const number = (name: string) => Number(geometry(name) ?? 0)
  if (geometry('r')) return [loop(number('cx'), number('cy'), number('r'))]
  return [rounded({ x: number('x'), y: number('y'), w: number('width'), h: number('height') }, number('rx'))]
}

function boundsOf(outlines: Point[][]): Box {
  const [xs, ys] = [0, 1].map((axis) => outlines.flat().map((point) => point[axis]))
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** The stretches of one height that are inside the outlines. */
function spansAt(outlines: Point[][], y: number): Span[] {
  const crossings = outlines.flatMap((points) => points.flatMap(([x, top], i) => {
    const [nextX, next] = points[(i + 1) % points.length]
    return (top <= y) === (next <= y) ? [] : [x + (nextX - x) * (y - top) / (next - top)]
  })).sort((a, b) => a - b)
  return crossings.flatMap((x, i) => i % 2 ? [[crossings[i - 1], x] as Span] : [])
}

/** Where the middle of something can be so that it stays inside when it reaches this far each way. */
function roomAt(outlines: Point[][], y: number, reach: number): Span[] {
  const both = (a: Span[], b: Span[]) => a.flatMap(([from, to]) =>
    b.map(([start, end]): Span => [Math.max(from, start), Math.min(to, end)]))
  return [y - reach, y + reach].reduce((room, at) => both(room, spansAt(outlines, at)), spansAt(outlines, y))
    .map(([from, to]): Span => [from + reach, to - reach]).filter(([from, to]) => from <= to)
}

interface Dots {
  outlines: Point[][]
  color: Color
  screen: Screen
  /** How far a dot may go under the line around it. */
  under?: number
  /** How far the print is moved down and to the right. What the face will cover is left out. */
  by?: number
  /** Says that the print isn't moved. In a chart, forced colors hide a line that has a transform. */
  inPlace?: boolean
}

/** Draws rows of dots inside the outlines, with one path for each size of dot. */
function dots({ outlines, color, screen: { pitch, radius }, under = 0, by = 0, inPlace }: Dots): string {
  const { x, y, w, h } = boundsOf(outlines)
  // A moved print shows only at its lower right, so its dots line up there. Any other is even on all sides.
  const last = radius(1, 1)
  const [originX, originY] = (by ? [x + w - last, y + h - last] : [x + w / 2, y + h / 2]).map(Math.floor)
  const paths = new Map<number, string>()
  const within = (spans: Span[], at: number) => spans.some(([from, to]) => at >= from - 1e-6 && at <= to + 1e-6)
  for (let row = Math.ceil((y - originY) / (pitch / 2)); originY + row * pitch / 2 <= y + h; row++) {
    const at = originY + row * pitch / 2
    const rooms = new Map<number, Span[]>()
    const roomFor = (r: number) => {
      if (!rooms.has(r)) rooms.set(r, roomAt(outlines, at, Math.max(0, r - under)))
      return rooms.get(r)!
    }
    const covered = by ? roomAt(outlines, at + by, last) : []
    const sizeAt = (dot: number) => {
      const r = radius((dot - x) / w, (at - y) / h)
      return r && within(roomFor(r), dot) && !within(covered, dot + by) ? r : 0
    }
    const start = originX + (row % 2 ? pitch / 2 : 0)
    const first = start + Math.ceil((x - start) / pitch) * pitch
    let size = 0, from = first
    for (let dot = first; dot <= x + w + pitch; dot += pitch) {
      const next = dot <= x + w ? sizeAt(dot) : 0
      if (next === size) continue
      // The line goes a little past its last dot, or rounding could lose it.
      const run = `M${place(from)} ${place(at)}h${place(dot - pitch - from + 1)}`
      if (size) paths.set(size, (paths.get(size) ?? '') + run)
      size = next
      from = dot
    }
  }
  const moved = by || inPlace ? ` transform="translate(${by} ${by})"` : ''
  return [...paths].map(([r, d]) =>
    `<path${moved} fill="none" ${stroke(color)} stroke-width="${place(2 * r)}" ` +
    `stroke-dasharray="0 ${pitch}" stroke-linecap="round" d="${d}"/>`).join('')
}

function lineOf({ line }: Shape, dashed = true) {
  const weight = line.weight === undefined ? '' : ` stroke-width="${line.weight}"`
  const dash = dashed && line.dash ? ` stroke-dasharray="${line.dash}"` : ''
  return weight + dash + (line.extra ? ' ' + line.extra : '')
}

/** The whole shape in one flat color, or only its outline. */
function flat(shape: Shape, color?: Color) {
  const { tag, geometry, face, line } = shape
  const paint = color ? fillAndStroke(color, line.color) : `fill="none" ${stroke(line.color)}`
  return `<${tag}${face ? ' class="face"' : ''} ${paint}${lineOf(shape)} ${geometry}/>`
}

/** The color of a group's dots, which is its ground's with a little ink. */
const groundDots = (color: Color, on: Ground) => mixed(color, 'ink', tinted, on)

function shell(shape: Shape, on: Ground): string {
  const { tag, geometry, face, line, by, edge, color } = shape
  if (!color) return flat(shape, face)
  if (shape.authored && !edge) return flat(shape, color)
  const outlines = outlinesIn((name) => attribute(geometry, name))
  const under = line.dash ? 0 : (line.weight ?? 1) / 2
  if (!face)
    return `<g class="shell">${dots({ outlines, under, color: groundDots(color, on), screen: ground })}${flat(shape)}</g>`
  if (edge && shape.size !== 'bar')
    return `<g class="shell">${dots({ outlines, color, by, screen: fine })}${flat(shape, face)}</g>`
  const screen = shape.size === 'part' ? growing : even
  return `<g class="shell"><${tag} class="face" ${fill(face)} ${geometry}/>` +
    dots({ outlines, color, under, screen }) +
    `<${tag} fill="none" ${stroke(line.color)}${lineOf(shape)} ${geometry}/></g>`
}

function inner(shape: Shape): string {
  if (!shape.inner) return ''
  const { kind, tag, geometry, dashed } = shape.inner
  const { weight = 1 } = shape.line
  const line = { ...shape.line, weight: kind === 'outline' ? Math.min(weight, innerLine) : shape.line.weight }
  return `<${tag} fill="none" ${stroke(line.color)}${lineOf({ ...shape, line }, dashed)} ${geometry}/>`
}

/** Draws a chart's shape in its face, dots and all, so what is drawn after every face still covers it. */
function chartLayer({ layer, kind, color, authored, element, write }: ChartLayer, on: Ground): string {
  if (layer === 'line' || kind === 'track') return write()
  if (kind === 'plate-dark') return ''
  const outlines = outlinesIn((name) => element.attributes[name])
  if (kind === 'plate-edge')
    return layer === 'color' ? dots({ outlines, color, by: 5, screen: fine }) : ''
  if (kind === 'area') {
    if (authored) return write({ transform: undefined })
    return dots({ outlines, color: groundDots(color, on), screen: ground, inPlace: true })
  }
  if (layer === 'color') return ''
  if (authored) return write({}, { fill: color })
  return write({}, { fill: mixed(color, 'face', pale, on) }) +
    dots({ outlines, color, under: 0.5, screen: kind === 'slice' ? coarse : even, inPlace: true })
}

/** The dots of a group for a frame that CSS draws. Two sets, half a step apart, are the rows and the rows between. */
const cssDots = ['0 0', '4px 4px'].map((at) =>
  'radial-gradient(color-mix(in srgb, var(--relay-work-ground) 92%, var(--relay-ink)) 1.1px, transparent 1.5px) ' +
  at + ' / 8px 8px').join(', ')

/** Press's print. */
export const halftone: Print = {
  turn: 0,
  draw: (shape, on) => shell(shape, on) + inner(shape),
  layer: chartLayer,
  behind: (color, face) => [face, color],
  // Words between dots lie on the paper. A patch in the ground's color would show.
  patch: (_, { palette, mode }) => ({ token: 'paper', mode, value: palette[mode].paper }),
  // The dots of a part in a story are where Relay's own color is.
  reach: (by) => by,
  frame: () => ({
    '--relay-frame-inset': '0',
    '--relay-frame-fill': cssDots,
  }),
}
