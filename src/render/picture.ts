/** Draws a picture inside Relay's own SVG. It writes fresh markup, and never copies any from the scene. */
import { seriesOf } from '../picture/kinds.js'
import { picturePaint, type PicturePaint } from '../picture/paint.js'
import { parseMarked, type Marked, type MarkedElement } from '../picture/svg.js'
import type { Draw } from './drawing.js'
import { dark, escape, light } from './ink.js'
import { seriesLegend } from './picture-legend.js'
import { fill, fillAndStroke, own, stroke, type Color, type Plates } from './plates.js'

/** The color of a role, in the mode that is drawn. */
export type ColorOf = (role: string) => Color

/** Returns the color of a role on these plates. */
const colorsOn = (colors: PicturePaint['colors'], plates: Plates): ColorOf => (role) => {
  const color = colors.get(role)
  if (!color) throw new Error('A drawing has a role without a color: ' + role)
  return typeof color === 'string' ? plates.ordinary[color] : own(color, plates.ordinary.ink)
}

/** Writes the fill and the stroke of an element. One that is `none` or `transparent` has no color to follow. */
function paintOf({ fill: filled, stroke: lined }: MarkedElement['attributes'], colorOf: ColorOf): string {
  const isRole = (value: string | undefined) => value !== undefined && value !== 'none' && value !== 'transparent'
  if (isRole(filled) && isRole(lined)) return ' ' + fillAndStroke(colorOf(filled), colorOf(lined))
  const one = (name: string, value: string | undefined, write: (color: Color) => string) =>
    value === undefined ? '' : ' ' + (isRole(value) ? write(colorOf(value)) : `${name}="${escape(value)}"`)
  return one('fill', filled, fill) + one('stroke', lined, stroke)
}

function attributesOf(attributes: MarkedElement['attributes'], colorOf: ColorOf): string {
  const { fill, stroke, ...rest } = attributes
  const plain = Object.entries(rest).map(([name, value]) => ` ${name}="${escape(value)}"`)
  return plain.join('') + paintOf(attributes, colorOf)
}

function markupOf(children: Marked['children'] | MarkedElement['children'], colorOf: ColorOf): string {
  return children
    .map((child) =>
      typeof child === 'string'
        ? escape(child)
        : `<${child.name}${attributesOf(child.attributes, colorOf)}>${markupOf(child.children, colorOf)}</${child.name}>`,
    )
    .join('')
}

/**
 * Writes the shapes and words of a checked drawing, with the colors of one mode and the names a page follows.
 *
 * @param width - How wide it's shown. The height follows from the drawing's own proportions.
 */
export function inlined(drawing: Marked, width: number, colors: PicturePaint['colors'], plates: Plates): string {
  const { viewBox, attributes, children } = drawing
  const colorOf = colorsOn(colors, plates)
  const place = `scale(${width / viewBox.width}) translate(${0 - viewBox.x} ${0 - viewBox.y})`
  return `<g class="face" transform="${place}"${attributesOf(attributes, colorOf)}>${markupOf(children, colorOf)}</g>`
}

/** Draws the picture as the face of its one part, so a page opens it and moves the camera as for any other. */
export const pictures: Draw = (view, _frame, layout, plates) => {
  const { height, picture } = view.layouts[layout]
  const { svg, width } = picture!
  const drawing = parseMarked(svg, view.picture!.own.length)!
  const { colors } = picturePaint(view.picture!, view.palette ?? { light, dark })
  const markup = `<g data-node="picture">${inlined(drawing, width, colors, plates)}</g>`
  if (seriesOf(view.picture!.data).length < 2) return { markup, height }
  const legend = seriesLegend(view.picture!, colorsOn(colors, plates), plates)
  return { markup, height, legend }
}
