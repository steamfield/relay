/** Blueprint draws a second line inside a job and extends the pen strokes at square corners. */
import { lineRatio } from '../../color/derive.js'
import { contrast, mix } from '../../color/value.js'
import { fill, stroke, type Color } from '../plates.js'
import type { ChartLayer, Ground, Print, Shape } from '../print.js'
import { inBoth, mixed } from './shades.js'
import { attribute, boundsOf, outlinesIn, type Point } from './trace.js'

const inset = 4
const smallInset = 3
const weight = 1.5
const leastChartSize = 14
/** The ink down the middle of a series' band, which is 5 or 6 px and has to show on both sides. */
const trackLine = 2

/** Keeps both versions of the shade for a page that changes mode. */
function over(color: Color, face: Color, on: Ground, blend: (ink: string, base: string, dark: boolean) => string): Color {
  const a = inBoth(color, on), b = inBoth(face, on)
  const shade = { light: blend(a.light, b.light, false), dark: blend(a.dark, b.dark, true) }
  return { token: 'shade', mode: on.mode, value: shade[on.mode], shade }
}

const pale = (color: Color, face: Color, on: Ground) =>
  over(color, face, on, (ink, base, dark) => mix(base, ink, dark ? 0.45 : 0.28))

const patch = (color: Color, on: Ground) => mixed(color, 'paper', 0.55, on)

/** Move just far enough toward black or white for the job to show against its actual face. */
function readable(ink: string, base: string) {
  const target = contrast('#ffffff', base) > contrast('#000000', base) ? '#ffffff' : '#000000'
  let pen = ink
  for (let i = 1; i <= 40 && contrast(pen, base) < lineRatio; i++) pen = mix(ink, target, i / 40)
  return pen
}

const place = (n: number) => Number(n.toFixed(5))

/** A scaled copy keeps even a curved path intact. The pen stays the same width. */
function inside({ x, y, w, h }: Shape['box'], by: number) {
  const sx = 1 - 2 * by / w, sy = 1 - 2 * by / h
  const move = `translate(${place(x * (1 - sx) + by)} ${place(y * (1 - sy) + by)})`
  return `${move} scale(${place(sx)} ${place(sy)})`
}

function corners({ tag, geometry, box, by, line, size }: Shape) {
  if (tag !== 'rect' || line.dash || Number(attribute(geometry, 'rx')) > 0) return ''
  if (size !== 'area' && size !== 'part') return ''
  const { x, y, w, h } = box
  if (!w || !h) return ''
  const far = Math.min(5, by)
  const at = (x: number, y: number, dx: number, dy: number) => `M${x} ${y}h${dx}M${x} ${y}v${dy}`
  const d = at(x, y, -3, -3) + at(x + w, y, far, -3) +
    at(x, y + h, -3, far) + at(x + w, y + h, far, far)
  return `<path d="${d}" fill="none" ${stroke(line.color)} stroke-width="0.9"/>`
}

function outline({ tag, geometry, line, inner, size }: Shape) {
  const width = line.weight ?? 1
  const pen = size === 'area' ? width : Math.max(width, 1.1)
  const dash = line.dash ? ` stroke-dasharray="${line.dash}"` : ''
  const extra = line.extra ? ' ' + line.extra : ''
  const ink = stroke(line.color)
  const outer = `<${tag} fill="none" ${ink} stroke-width="${pen}"${dash}${extra} ${geometry}/>`
  if (!inner) return outer
  return outer + `<${inner.tag} fill="none" ${ink} stroke-width="${Math.min(pen, weight)}"` +
    `${inner.dashed ? dash : ''}${extra} ${inner.geometry}/>`
}

function jobLine(shape: Shape, pen: Color) {
  const { tag, geometry, inner, size } = shape
  // A frame already has its own second outline. Start the inset there, including for a ring.
  const box = inner?.kind === 'outline'
    ? boundsOf(outlinesIn(name => attribute(inner.geometry, name))) : shape.box
  const by = size === 'small' || size === 'sample' ? smallInset : inset
  if (Math.min(box.w, box.h) <= 2 * (by + weight)) return ''
  const source = inner?.kind === 'outline' ? inner : { tag, geometry }
  return `<${source.tag} ${source.geometry} fill="none" ${stroke(pen)} stroke-width="${weight}" ` +
    `vector-effect="non-scaling-stroke" transform="${inside(box, by)}"/>`
}

function draw(shape: Shape, on: Ground) {
  const { tag, geometry, color, face, edge, authored } = shape
  const flat = authored && !edge
  let base = face
  let job = ''
  if (color && flat) base = color
  else if (color && !face) base = patch(color, on)
  else if (color && face) {
    base = edge ? face : pale(color, face, on)
    const pen = authored || shape.current ? color : over(color, base, on, readable)
    job = jobLine(shape, pen)
  }
  const paint = base ? fill(base) : 'fill="none"'
  const back = `<${tag}${face ? ' class="face"' : ''} ${paint} ${geometry}/>`
  return `<g class="shell">${back}${job}${outline(shape)}${corners(shape)}</g>`
}

/** A whole pie has no cut. Each rim is two semicircles, and the hole grows as the outside shrinks. */
function ringLine(outlines: Point[][]) {
  return outlines.map((loop, i) => {
    const { x, y, w, h } = boundsOf([loop])
    const r = w / 2 + (i ? smallInset : -smallInset)
    const arc = `a${r} ${r} 0 1 0 `
    return `M${x + w / 2 - r} ${y + h / 2}${arc}${2 * r} 0${arc}${-2 * r} 0Z`
  }).join('')
}

/** A scaled slice could cross a cut or the hole. Move the arcs and each straight cut inward separately. */
function sliceLine(d: string, outlines: Point[][]) {
  if (!d.includes('L')) return ringLine(outlines)
  // The last point and the first lie on one cut. Its length is the difference between the two radii.
  const [rim] = d.split('L')
  const radius = Number(/A([\d.]+)/.exec(rim)?.[1])
  const [x, y] = outlines[0][0], [u, v] = outlines[0].at(-1)!
  const depth = Math.hypot(x - u, y - v)
  if (!radius || depth < leastChartSize) return ''
  const cx = x + radius * (u - x) / depth, cy = y + radius * (v - y) / depth
  const start = Math.atan2(y - cy, x - cx)
  const [lastX, lastY] = rim.slice(rim.lastIndexOf(' ') + 1).split(',').map(Number)
  const end = Math.atan2(lastY - cy, lastX - cx)
  const turn = (end - start + 2 * Math.PI) % (2 * Math.PI)
  const outer = radius - smallInset
  if (!(turn > 2 * Math.asin(smallInset / outer))) return ''
  const point = (r: number, angle: number) =>
    `${(cx + r * Math.cos(angle)).toFixed(2)} ${(cy + r * Math.sin(angle)).toFixed(2)}`
  const arc = (r: number, forward: boolean) => {
    const angle = Math.asin(smallInset / r)
    const from = point(r, start + angle), to = point(r, end - angle)
    const large = Number(turn - 2 * angle > Math.PI)
    return (forward ? from : to) + `A${r} ${r} 0 ${large} ${Number(forward)} ` + (forward ? to : from)
  }
  const hole = Math.max(0, radius - depth) + smallInset
  // In a narrow wedge the two inset cuts meet before they reach the hole.
  const tip = smallInset / Math.sin(turn / 2)
  const inner = turn <= Math.PI && tip >= hole ? point(tip, start + turn / 2) : arc(place(hole), false)
  return 'M' + arc(outer, true) + 'L' + inner + 'Z'
}

function chartLine({ element: { attributes }, kind, color, write }: ChartLayer) {
  const outlines = outlinesIn(name => attributes[name])
  const box = boundsOf(outlines)
  if (Math.min(box.w, box.h) < leastChartSize) return ''
  const line = { fill: 'none', 'stroke-width': weight }
  if (kind === 'slice' && attributes.d) {
    const d = sliceLine(attributes.d, outlines)
    return d ? write({ ...line, d, 'stroke-linejoin': 'round' }, { stroke: color }) : ''
  }
  return write({ ...line, transform: inside(box, smallInset), 'vector-effect': 'non-scaling-stroke' }, { stroke: color })
}

function chartLayer(mark: ChartLayer, on: Ground) {
  const { layer, kind, color, authored, write } = mark
  if (kind === 'track') {
    // Forced colors hide a line that has a transform, so only the band keeps one.
    if (layer === 'color') return write({ transform: 'translate(0 0)' })
    return write({ 'stroke-width': Math.min(trackLine, Number(mark.element.attributes['stroke-width'])) })
  }
  if (layer === 'line') {
    if (kind === 'plate-dark' || kind === 'plate-edge') return write() + chartLine(mark)
    return write()
  }
  if (kind === 'plate-dark' || kind === 'plate-edge') return ''
  if (kind === 'area') return write({ transform: undefined }, { fill: authored ? color : patch(color, on) })
  if (layer === 'color') return ''
  if (authored) return write({}, { fill: color })
  return write({}, { fill: mixed(color, 'paper', 0.65, on) }) + chartLine(mark)
}

/** The background of a folded section leaves a one-pixel border showing on all four sides. */
const frameFill = 'linear-gradient(color-mix(in srgb, var(--relay-work-ground) 55%, var(--relay-paper)) 0 0) ' +
  'center / calc(100% - 2px) calc(100% - 2px) no-repeat, var(--relay-border)'

/** The drafting lines, grounds and folded sections of Blueprint. */
export const inline: Print = {
  turn: 0,
  draw,
  layer: chartLayer,
  behind: (color, face, on) => [pale(color, face, on)],
  patch,
  reach: () => 0,
  frame: () => ({
    '--relay-frame-inset': '4px',
    '--relay-frame-fill': frameFill,
  }),
}
