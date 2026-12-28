/** Blocks draws the two visible sides of a solid piece under its face. */
import { contrast, mix } from '../../color/value.js'
import { fill, fillAndStroke, stroke, type Color } from '../plates.js'
import type { ChartLayer, Ground, Print, Shape } from '../print.js'
import { inBoth, mixed } from './shades.js'
import { attribute, outlinesIn, type Point } from './trace.js'

/** The right edge still contrasts with the sheet behind it in a stack. */
const neutral = { light: '#939fb2', dark: '#8594ad' }
const depth = 6
const small = 4
/** How heavy the outline of a job can be. Next to the sides, two weights in between look the same. */
const jobLines = [1.75, 2, 2.3, 3]
const chart = 5

/** A rim has to stand out on the paper and against the color inside it. */
function rim(color: string, paper: string, dark: boolean) {
  const ink = contrast('#ffffff', paper) > contrast('#000000', paper) ? '#ffffff' : '#000000'
  const start = dark ? color : mix(color, '#1c2333', 0.4)
  for (let i = 0; i < 40; i++) {
    const line = mix(start, ink, i / 40)
    if (contrast(line, paper) >= 3 && contrast(line, color) >= 3) return line
  }
  return ink
}

/** Every shade carries its other mode for a page whose paper changes. */
function shades(color: Color | undefined, on: Ground, area = false) {
  const { light, dark } = color ? inBoth(color, on) : neutral
  const { mode, palette } = on
  const pair = (day: string, night: string): Color => ({
    value: mode === 'light' ? day : night, mode, token: 'shade', shade: { light: day, dark: night },
  })
  return {
    right: pair(mix(light, '#1c2333', area ? 0.09 : 0.16), mix(dark, '#000000', 0.22)),
    lower: pair(mix(light, '#1c2333', 0.36), mix(dark, '#000000', 0.42)),
    rim: pair(rim(light, palette.light.paper, false), rim(dark, palette.dark.paper, true)),
  }
}

type Shades = ReturnType<typeof shades>
const path = (d: string, color: Color) => `<path d="${d}" ${fill(color)}/>`
const place = (n: number) => Number(n.toFixed(2))

/** The visible half of a clockwise outline runs from the upper right tangent to the lower left one. */
function sides(points: Point[], by: number, { right, lower }: Shades) {
  if (!by || !points.length) return ''
  const extreme = (score: (x: number, y: number) => number) =>
    points.reduce((best, p, i) => score(...p) > score(...points[best]) ? i : best, 0)
  const first = extreme((x, y) => x - y)
  const last = extreme((x, y) => y - x)
  const corner = extreme((x, y) => x + y)
  const between = (a: number, b: number) =>
    a <= b ? points.slice(a, b + 1) : points.slice(a).concat(points.slice(0, b + 1))

  // The darker strip overlaps the lighter one so antialiasing can't open a seam between them.
  function strip(edge: Point[], color: Color) {
    if (edge.length < 2) return ''
    const rounded = edge.map((point) => point.map(place))
    const [x, y] = rounded[0]
    const steps = rounded.slice(1).map(([u, v], i) => [place(u - rounded[i][0]), place(v - rounded[i][1])])
    const along = steps.map(([dx, dy]) => `${dx} ${dy}`).join(' ')
    const back = steps.reverse().map(([dx, dy]) => `${-dx} ${-dy}`).join(' ')
    return path(`M${x} ${y}l${by} ${by} ${along} ${-by} ${-by} ${back}Z`, color)
  }
  return strip(between(first, last), right) + strip(between(corner, last), lower)
}

function outline({ line, size, current, color, edge }: Shape, dashed = true) {
  const dash = dashed && line.dash ? ` stroke-dasharray="${line.dash}"` : ''
  const { weight = 1 } = line
  // A heavier edge distinguishes a job from plain work even when the two sides look alike in gray.
  const job = edge && color
  // A fine line of a part is too thin next to the sides. Notes and groups stay lighter than parts.
  const part = size !== 'area' && line.weight ? Math.max(weight, 1.25) : weight
  const normal = current || job ? 1.75 : dash ? 1.5 : size === 'small' ? 0.9 : part
  const heavy = job ? jobLines.find((least) => least >= weight) ?? weight : weight
  const width = weight > 1.25 ? heavy : normal
  return ` stroke-width="${width}"` + dash + (line.extra ? ' ' + line.extra : '')
}

function block(shape: Shape, on: Ground) {
  const { tag, geometry, box, line, color, face, edge, current, size, inner } = shape
  const ink = shades(color, on, size === 'area')
  const top = edge ? face : color ?? face
  const keep = current || line.dash || line.color.shade || !top || line.color.token === 'action'
  const pen = keep ? line.color : ink.rim
  const paint = top ? fillAndStroke(top, pen) : `fill="none" ${stroke(pen)}`
  const front = `<${tag}${face ? ' class="face"' : ''} ${paint}${outline(shape)} ${geometry}/>`
  const inside = inner ? `<${inner.tag} fill="none" ${stroke(pen)}${outline(shape, inner.dashed)} ${inner.geometry}/>` : ''
  if (!top || !box.w || !box.h) return front + inside
  const by = Math.min(shape.by, size === 'small' ? small : depth)
  const [points] = outlinesIn((name) => attribute(geometry, name))
  return sides(points, by, ink) + front + inside
}

/** A bar stops at its axis, even when shorter than the bevel at its other end. */
function bar({ x, y, width, height }: Record<string, string>, up: boolean, ink: Shades) {
  const right = +x + +width, bottom = +y + +height
  if (!+width || !+height) return ''
  return up
    ? path(`M${right} ${y}l${chart} ${Math.min(chart, +height)}V${bottom}h-${chart}Z`, ink.right)
    : path(`M${x} ${bottom}l${Math.min(chart, +width)} ${chart}H${right}v-${chart}Z`, ink.lower)
}

/** The cross of a reverted commit is drawn over the dot, in the ordinary stroke. */
function dotFace(color: Color, on: Ground) {
  const { light, dark } = inBoth(color, on)
  const clear = (mode: Ground['mode'], value: string) => contrast(value, on.palette[mode].stroke) >= 3
  if (clear('light', light) && clear('dark', dark)) return color
  return mixed(color, 'paper', 0.75, on)
}

function chartLayer({ layer, kind, color, element, write, authored }: ChartLayer, on: Ground) {
  const at = element.attributes
  if (kind === 'area' && layer === 'color') return write({ transform: undefined })
  if (layer === 'color' && kind !== 'track') return ''
  const ink = shades(color, on)
  // Forced colors hide a line that has a transform, so only the band keeps one.
  if (kind === 'track') return layer === 'line' ? write({}, { stroke: ink.rim }) : write({ transform: 'translate(0 0)' })
  if (layer === 'line') {
    const line = at.stroke?.startsWith('own') ? write() : write({}, { stroke: ink.rim })
    // A Git tag has its fill and outline together, on the only layer it has.
    if (kind !== 'sample' || !at.points) return line
    const points = at.points.split(' ').map((pair) => pair.split(',').map(Number) as Point)
    return sides(points, small, ink) + line
  }
  const face = kind === 'dot' && !authored ? dotFace(color, on) : color
  const top = kind === 'plate-edge' || kind === 'plate-dark' ? '' : write({}, { fill: face })
  if (kind === 'slice') return top
  if (kind === 'bar-up' || kind === 'bar-side') return bar(at, kind === 'bar-up', ink) + top
  const by = kind === 'dot' ? 3 : kind === 'sample' ? small : chart
  return sides(outlinesIn((name) => at[name])[0], by, ink) + top
}

/** The ground of a folded section, with a strip of each shade beyond its outline. */
const work = 'var(--relay-work-ground)'
const strip = (share: number) => `color-mix(in srgb, ${work} ${share}%, #101625)`

/** Blocks's print. */
export const side: Print = {
  head: 1,
  draw: block,
  layer: chartLayer,
  reach: (by) => Math.min(by, depth),
  frame: () => ({
    '--relay-frame-inset': '0 -6px -6px 0',
    '--relay-frame-fill': `linear-gradient(${work} 0 0) 0 0 / calc(100% - 6px) calc(100% - 6px) no-repeat, ` +
      `conic-gradient(at calc(100% - 6px) calc(100% - 6px), ${strip(91)} 135deg, ${strip(64)} 0)`,
  }),
}
