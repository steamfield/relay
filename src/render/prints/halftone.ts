/**
 * Press's print: a job's color as dots under heavy lines, as in a newspaper.
 *
 * A row of dots is one dashed line with round caps and no length to its dashes. It starts and ends inside the
 * shape, so nothing has to be cut, and the drawing needs no pattern, clip or ID.
 */
import { textRatio } from '../../color/derive.js'
import { contrast } from '../../color/value.js'
import type { Shade } from '../../contract.js'
import { fill, fillAndStroke, stroke, type Color } from '../plates.js'
import type { ChartLayer, Ground, Print, Shape } from '../print.js'
import { mixed } from './shades.js'
import { attribute, boundsOf, outlinesIn, type Point } from './trace.js'

type Span = [from: number, to: number]

/**
 * From one dot to the next in a row, and the radius of a dot. Rows are half of that distance apart and every second
 * one is moved, as in print. The distances are even numbers, so places are whole ones and a file stays small.
 */
interface Screen {
  pitch: number
  radius: number
}
const even: Screen = { pitch: 6, radius: 1.6 }
/** A pie has long rows of dots that all differ, so larger dots save the most there. */
const coarse: Screen = { pitch: 8, radius: 2.1 }
/** A group's dots are behind lines and words, so they are small and further apart. */
const ground: Screen = { pitch: 8, radius: 1.1 }
/** Only a few pixels of a moved print show, so its dots are fine enough for two rows of them. */
const fine: Screen = { pitch: 4, radius: 1.3 }
/**
 * How much of the color can be in the flat fill under its dots. Bright gaps between them would make words hard to
 * read, so the first of these is used where one ink reads on the fill and on the dots.
 */
const shares = [0.5, 0.6, 0.7, 0.8, 0.9, 1]
/** How much of a ground's color is in its dots. The rest is ink, or pale dots would fade into the paper. */
const tinted = 0.92
/** An inner outline is thinner than the outer one, or the two would close the gap between them. */
const innerLine = 1.5

const place = (value: number) => Number(value.toFixed(1))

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

/** Draws rows of dots inside the outlines, all in one path. */
function dots({ outlines, color, screen: { pitch, radius }, under = 0, by = 0, inPlace }: Dots): string {
  const { x, y, w, h } = boundsOf(outlines)
  // A moved print shows only at its lower right, so its dots line up there. Any other is even on all sides.
  const [originX, originY] = (by ? [x + w - radius, y + h - radius] : [x + w / 2, y + h / 2]).map(Math.floor)
  const within = (spans: Span[], at: number) => spans.some(([from, to]) => at >= from - 1e-6 && at <= to + 1e-6)
  let d = ''
  for (let row = Math.ceil((y - originY) / (pitch / 2)); originY + row * pitch / 2 <= y + h; row++) {
    const at = originY + row * pitch / 2
    const room = roomAt(outlines, at, Math.max(0, radius - under))
    const covered = by ? roomAt(outlines, at + by, radius) : []
    const start = originX + (row % 2 ? pitch / 2 : 0)
    let from: number | undefined
    for (let dot = start + Math.ceil((x - start) / pitch) * pitch; dot <= x + w + pitch; dot += pitch) {
      const shown = within(room, dot) && !within(covered, dot + by)
      if (shown) from ??= dot
      else if (from !== undefined) {
        // The line goes a little past its last dot, or rounding could lose it.
        d += `M${place(from)} ${place(at)}h${place(dot - pitch - from + 1)}`
        from = undefined
      }
    }
  }
  if (!d) return ''
  const moved = by || inPlace ? ` transform="translate(${by} ${by})"` : ''
  return `<path${moved} fill="none" ${stroke(color)} stroke-width="${place(2 * radius)}" ` +
    `stroke-dasharray="0 ${pitch}" stroke-linecap="round" d="${d}"/>`
}

/** The flat fill under dots of a color. A very dark or bright color gets one closer to its own. */
function underDots(color: Color, on: Ground): Color {
  const fills = shares.map((share) => mixed(color, 'face', share, on).shade!)
  const [full] = fills.slice(-1)
  const paleIn = (mode: keyof Shade) => fills.find((each) => ['#000000', '#ffffff'].some((ink) =>
    contrast(ink, each[mode]) >= textRatio && contrast(ink, full[mode]) >= textRatio))![mode]
  const shade = { light: paleIn('light'), dark: paleIn('dark') }
  return { token: 'shade', mode: on.mode, value: shade[on.mode], shade }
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
  return `<g class="shell"><${tag} class="face" ${fill(underDots(color, on))} ${geometry}/>` +
    dots({ outlines, color, under, screen: even }) +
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
  return write({}, { fill: underDots(color, on) }) +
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
  behind: (color, _, on) => [underDots(color, on), color],
  // Words between dots lie on the paper. A patch in the ground's color would show.
  patch: (_, { palette, mode }) => ({ token: 'paper', mode, value: palette[mode].paper }),
  // The dots of a part in a story are where Relay's own color is.
  reach: (by) => by,
  frame: () => ({
    '--relay-frame-inset': '0',
    '--relay-frame-fill': cssDots,
  }),
}
