/**
 * Transit's print: a metro map, where the outline of a shape carries its color.
 *
 * Most shapes are one element, a flat face with a heavy outline, so the drawing needs no pattern, clip or ID.
 */
import { lineRatio, textRatio } from '../../color/derive.js'
import type { Token } from '../../color/ink.js'
import { contrast, mix, shade } from '../../color/value.js'
import { fillAndStroke, stroke, type Color } from '../plates.js'
import type { ChartLayer, Ground, Print, Shape } from '../print.js'
import { inBoth, mixed } from './shades.js'

type Mode = Ground['mode']

/** How much of a job's color is in the face behind its words. */
const tint = { light: 0.16, dark: 0.35 }
/** What an outline gains when it has a color, which looks thinner than ink. The next weight up is still heavier. */
const colored = 0.2
/** How far an author's color shows on each side of a line in another color, which would hide it in a story. */
const band = 2.5
/** How much of its color a group's ground keeps. Links, lifelines and words lie on it, and need the contrast. */
const paleness = 0.7
/** A group is behind everything, so its outline is thinner than the look's. */
const areaLine = 1.25
/** A second whole outline, and a lid in the legend, are thinner than the outline, or the two would close the gap. */
const innerLine = 1.5
/** The line of a series or a branch, as heavy as the links of the theme. */
const trackLine = 5
/** The paper on each side of such a line, which keeps it apart from a bar or another line that it crosses. */
const trackEdge = 1.5
/** The bars of a chart can be close together, so their outline adds little to their size. */
const chartLine = 1.25
/** How finely a color moves while it looks for one that can be seen. */
const steps = 64
/** Outlines that Relay draws in a gray of their own surface, and Transit in ink. */
const grays = ['stroke', 'plateStroke', 'waitingStroke', 'onPlate', 'onWaiting']

/** Makes a color from how it looks in each mode, so a page can change mode without drawing again. */
function eachMode({ mode }: Ground, colorIn: (mode: Mode) => string): Color {
  const both = { light: colorIn('light'), dark: colorIn('dark') }
  return { token: 'shade', mode, value: both[mode], shade: both }
}

/** A color of the palette, in the mode that is drawn. */
const inPalette = (token: Token, { palette, mode }: Ground): Color => ({ token, mode, value: palette[mode][token] })

/** The face of a part with a job: mostly paper, so ink can be read on it. */
function tinted(color: Color, face: Color, on: Ground): Color {
  const [job, behind] = [inBoth(color, on), inBoth(face, on)]
  return eachMode(on, (mode) => mix(behind[mode], job[mode], tint[mode]))
}

/**
 * Finds the shade closest to a color that passes a test. Its hue stays.
 *
 * @returns Undefined when even black and white fail.
 */
function nearest(color: string, passes: (shade: string) => boolean): string | undefined {
  for (let step = 0; step <= steps; step++) for (const way of [-1, 1]) {
    const moved = shade(color, [way * step / steps, 1])
    if (passes(moved)) return moved
  }
}

/** The ground of a group, which leaves enough paper in it. */
const pale = (color: Color, on: Ground) => mixed(color, 'paper', paleness, on)

/** What a group without a ground of its own can lie on. */
const grounds = (on: Ground) =>
  (['workGround', 'storeGround', 'laterGround'] as const).map((token) => pale(inPalette(token, on), on))

/** The color of an outline, dark or light enough to stand out from the paper and, where it can, from what it is on. */
function lineIn(color: Color, behind: Color[], on: Ground): Color {
  const [line, others] = [inBoth(color, on), behind.map((other) => inBoth(other, on))]
  return eachMode(on, (mode) => {
    const { paper } = on.palette[mode]
    const standsOut = (moved: string) => contrast(moved, paper) >= lineRatio
    return nearest(line[mode], (moved) =>
      standsOut(moved) && others.every((other) => contrast(moved, other[mode]) >= lineRatio))
      ?? nearest(line[mode], standsOut)!
  })
}

/** What fills a shape. A story keeps the face clear, but a bar has no words on it. A group has only its ground. */
function faceOf({ color, face, edge, authored, size }: Shape, on: Ground): Color | undefined {
  if (!color || (edge && face && size !== 'bar')) return face
  if (authored) return color
  return size === 'area' || !face ? pale(color, on) : tinted(color, face, on)
}

/** The color of a shape's outline. An author's own line wins over the color of the job. */
function penOf({ color, line, size, current }: Shape, face: Color | undefined, on: Ground): Color {
  if (line.color.token === 'own' || current) return line.color
  if (line.color.token === 'border') return lineIn(line.color, face ? [face] : grounds(on), on)
  if (color && size !== 'area') return lineIn(color, face ? [face] : [], on)
  return grays.includes(line.color.token) ? inPalette('ink', on) : line.color
}

function weightOf({ color, line: { weight = 1 }, size, current }: Shape): number {
  if (size === 'area') return current ? weight : areaLine
  return color ? weight + colored : weight
}

function draw(shape: Shape, on: Ground): string {
  const { tag, geometry, line, inner, size } = shape
  const face = faceOf(shape, on)
  const pen = penOf(shape, face, on)
  const weight = weightOf(shape)
  const styled = (width: number, dashed = true) => `stroke-width="${width}"` +
    (dashed && line.dash ? ` stroke-dasharray="${line.dash}"` : '') + (line.extra ? ' ' + line.extra : '')
  // In a story the face is clear, so a color under an author's own line would show nowhere.
  const under = shape.edge && shape.authored && shape.color && line.color.token === 'own' && size !== 'bar'
    ? `<${tag} fill="none" ${stroke(shape.color)} stroke-width="${weight + 2 * band}" ${geometry}/>` : ''
  const paint = face ? `class="face" ${fillAndStroke(face, pen)}` : `fill="none" ${stroke(pen)}`
  const outer = `${under}<${tag} ${paint} ${styled(weight)} ${geometry}/>`
  if (!inner) return outer
  const second = inner.kind === 'outline' || size === 'sample' ? Math.min(weight, innerLine) : weight
  return outer + `<${inner.tag} fill="none" ${stroke(pen)} ${styled(second, inner.dashed)} ${inner.geometry}/>`
}

/** The flat color of a chart's shape. It stands out from the paper as far as the ink on it can still be read. */
function flat(color: Color, on: Ground): Color {
  const own = inBoth(color, on)
  return eachMode(on, (mode) => {
    const { paper, ink } = on.palette[mode]
    return nearest(own[mode], (fill) => contrast(fill, paper) >= lineRatio && contrast(fill, ink) >= textRatio)
      ?? own[mode]
  })
}

/** Paper keeps two slices apart. A slice as pale as the paper gets a line that can be seen, or it would be gone. */
function betweenSlices(color: Color, on: Ground): Color {
  const [fill, seen] = [inBoth(flat(color, on), on), inBoth(lineIn(color, [], on), on)]
  return eachMode(on, (mode) => {
    const { paper } = on.palette[mode]
    return contrast(fill[mode], paper) >= lineRatio ? paper : seen[mode]
  })
}

/** A line in its color with paper beside it. Forced colors hide a line that has a transform, so the paper has one. */
function trackOf(color: Color, write: ChartLayer['write'], on: Ground): string {
  const edge = { transform: 'translate(0 0)', 'stroke-width': trackLine + 2 * trackEdge }
  return write(edge, { stroke: inPalette('paper', on) }) +
    write({ 'stroke-width': trackLine }, { stroke: lineIn(color, [], on) })
}

/** The line around a shape in a chart, or the line that is the whole shape. */
function chartOutline({ kind, color, authored, element, write }: ChartLayer, on: Ground): string {
  const { attributes } = element
  if (attributes.stroke.startsWith('own')) return write()
  // The tag of a commit is a label, with a fill for its words.
  if (kind === 'sample' && attributes.fill !== 'none') return write({}, { stroke: inPalette('ink', on) })
  if (kind === 'track') return trackOf(color, write, on)
  if (kind === 'area') return write({ 'stroke-width': areaLine }, {
    stroke: lineIn(inPalette('border', on), [authored ? color : pale(color, on)], on),
  })
  // An author's color can be as pale as the paper, so its outline differs from both.
  if (authored) return write({}, { stroke: lineIn(color, [color], on) })
  // A chart leaves out the slices that are thinner than its line.
  if (kind === 'slice') return write({}, { stroke: betweenSlices(color, on) })
  const isBar = kind === 'bar-up' || kind === 'bar-side'
  return write(isBar ? { 'stroke-width': chartLine } : {},
    { stroke: lineIn(kind === 'dot' ? color : flat(color, on), [], on) })
}

/** Draws a chart's color in its face, so what is drawn after every face still covers it. */
function chartLayer(layer: ChartLayer, on: Ground): string {
  const { kind, color, authored, write } = layer
  if (layer.layer === 'line') return chartOutline(layer, on)
  if (kind === 'area')
    return layer.layer === 'color' ? write({ transform: undefined }, { fill: authored ? color : pale(color, on) }) : ''
  // These have a clear or a dark face, which comes with their outline. A track is only a line.
  if (layer.layer === 'color' || kind === 'plate-edge' || kind === 'plate-dark') return ''
  if (authored) return write({}, { fill: color })
  // A dot is a station. Its clear face shows where it is on its line, on a bar, and under the cross of a revert.
  return kind === 'dot' ? write() : write({}, { fill: flat(color, on) })
}

/** Transit's print. */
export const outline: Print = {
  draw,
  layer: chartLayer,
  behind: (color, face, on) => [tinted(color, face, on)],
  patch: pale,
  reach: () => 0,
  frame: () => ({
    '--relay-frame-inset': '0',
    '--relay-frame-line': areaLine + 'px',
    '--relay-frame-fill': `color-mix(in srgb, var(--relay-work-ground) ${paleness * 100}%, var(--relay-paper))`,
  }),
}
