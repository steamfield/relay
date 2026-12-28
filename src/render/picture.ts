/** Draws a picture inside Relay's own SVG. It writes fresh markup, and never copies any from the scene. */
import { picturePaint, type PicturePaint } from '../color/picture-paint.js'
import { parseMarked, type Marked, type MarkedElement } from '../picture/svg.js'
import type { ChartLayer } from './print.js'
import type { DrawnLook } from './look.js'
import type { Draw } from './drawing.js'
import { dark, light } from '../color/ink.js'
import { escape } from './text.js'
import { fill, fillAndStroke, own, stroke, type Color, type ColorOf, type Plates } from './plates.js'

/** Returns the color of a role on these plates. */
const colorsOn = (colors: PicturePaint['colors'], plates: Plates): ColorOf => (role) => {
  const color = colors.get(role)
  if (!color) throw new Error('A drawing has a role without a color: ' + role)
  return typeof color === 'string' ? plates.ordinary[color] : own(color, plates.ordinary.ink)
}

type Attributes = Record<string, string | number | undefined>
type Paint = { fill?: Color; stroke?: Color }

/** Writes both colors together so a pair of shades shares one style. */
function attributesOf(attributes: Attributes, colorOf: ColorOf, paint: Paint = {}): string {
  const { fill: filled, stroke: lined, ...rest } = attributes
  const color = (role: Attributes[string]) => role && role !== 'none' ? colorOf(String(role)) : undefined
  const inside = paint.fill ?? color(filled)
  const edge = paint.stroke ?? color(lined)
  let plain = ''
  for (const [name, value] of Object.entries(rest))
    if (value !== undefined) plain += ` ${name}="${escape(String(value))}"`
  if (inside && edge) return plain + ' ' + fillAndStroke(inside, edge)
  return plain + (inside ? ' ' + fill(inside) : filled === 'none' ? ' fill="none"' : '') +
    (edge ? ' ' + stroke(edge) : lined === 'none' ? ' stroke="none"' : '')
}

interface Chart {
  look: DrawnLook
  colorOf: ColorOf
  pieWidthGiven: boolean
}

/** Writes a checked element. A print can draw the same layer again with another paint or geometry. */
function markupOf(child: MarkedElement | string, chart: Chart): string {
  if (typeof child === 'string') return escape(child)
  const { look, colorOf } = chart
  const { print, ...attributes }: Record<string, string> = child.attributes
  const inside = child.children.map(next => markupOf(next, chart)).join('')
  const write: ChartLayer['write'] = (changes, paint) => {
    const placed = attributesOf({ ...attributes, ...changes }, colorOf, paint)
    return `<${child.name}${placed}>${inside}</${child.name}>`
  }
  if (!print) return write()
  const width = attributes['stroke-width']
  if (print === 'link') return write(width ? { 'stroke-width': Number(width) / 1.5 * look.link.rest } : {})
  if (print === 'head') {
    if (look.link.head === 1) return write()
    const turn = attributes.transform ? attributes.transform + ' ' : ''
    return write({ transform: turn + `scale(${look.link.head})` })
  }

  const [layer, kind, role] = print.split(':') as [ChartLayer['layer'], ChartLayer['kind'], string]
  if (attributes.rx === '3') attributes.rx = String(look.corner.sample)
  if (layer === 'line' && width === '1.25' && !(kind === 'slice' && chart.pieWidthGiven))
    attributes['stroke-width'] = String(look.line.rest)
  if (layer === 'line' && kind === 'track' && width === '2') attributes['stroke-width'] = String(look.link.main)
  return look.print.layer({
    layer, kind, color: colorOf(role), authored: role.includes('own'), element: { ...child, attributes }, write,
  }, look.ground)
}

function hasPrint(child: MarkedElement | string): boolean {
  return typeof child !== 'string' && (!!child.attributes.print || child.children.some(hasPrint))
}

/**
 * Writes the shapes and words of a checked drawing, with the colors of one mode and the names a page follows.
 *
 * @param width - How wide it's shown. The height follows from the drawing's own proportions.
 */
export function inlined(
  drawing: Marked, width: number, colors: PicturePaint['colors'], plates: Plates, pieWidthGiven = false,
): string {
  const { viewBox, attributes, children } = drawing
  const colorOf = colorsOn(colors, plates)
  const chart = { look: plates.look, colorOf, pieWidthGiven }
  const root = attributes['font-family'] && children.some(hasPrint)
    ? { ...attributes, 'font-family': plates.look.font } : attributes
  const body = children.map(child => markupOf(child, chart)).join('')
  const place = `scale(${width / viewBox.width}) translate(${0 - viewBox.x} ${0 - viewBox.y})`
  return `<g class="face" transform="${place}"${attributesOf(root, colorOf)}>${body}</g>`
}

/** Draws the picture as the face of its one part, so a page opens it and moves the camera as for any other. */
export const pictures: Draw = (view, _frame, layout, plates) => {
  const { height, picture } = view.layouts[layout]
  const { svg, width } = picture!
  const drawing = parseMarked(svg, view.picture!.own.length)!
  const { colors } = picturePaint(view.picture!, view.palette ?? { light, dark })
  const pieWidthGiven = view.picture!.options.pieStrokeWidth !== undefined
  const markup = `<g data-node="picture">${inlined(drawing, width, colors, plates, pieWidthGiven)}</g>`
  return { markup, height }
}
