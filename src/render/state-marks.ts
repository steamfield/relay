/** Draws the dots, diamonds and bars of a state diagram, on the map and in the legend. */
import type { Mark, Point, Rect } from '../contract.js'
import { paths } from './outlines.js'
import { fill, stroke, type Plates } from './plates.js'

/**
 * Fills its box, so a link that ends on the box ends on the mark.
 *
 * @param color - Blue for a mark that something is at or came through.
 */
export function drawMark(
  mark: Mark, box: Point & Pick<Rect, 'w' | 'h'>, p: Plates['ordinary'], color = p.stroke,
): string {
  const { x, y, w, h } = box
  const circle = (radius: number) => `cx="${x + w / 2}" cy="${y + h / 2}" r="${radius}"`
  switch (mark) {
    case 'start':
      return `<circle class="face" ${circle(w / 2)} ${fill(color)}/>`
    case 'end':
      return (
        `<circle class="face" ${circle(w / 2)} ${fill(p.face)} ${stroke(color)} stroke-width="1.5"/>` +
        `<circle ${circle(w / 4)} ${fill(p.stroke)}/>`
      )
    case 'choice':
      return (
        `<path class="face" transform="translate(${x} ${y})" d="${paths('diamond', w, h)!.face}" ` +
        `${fill(p.tint)} ${stroke(p.stroke)} stroke-width="1.25"/>`
      )
    case 'fork':
    case 'join':
      return `<rect class="face" x="${x}" y="${y}" width="${w}" height="${h}" rx="2" ${fill(color)}/>`
  }
}
