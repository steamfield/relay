/** Draws the dots, diamonds and bars of a state diagram, on the map and in the legend. */
import type { Mark, Point, Rect } from '../contract.js'
import { paths } from './outlines.js'
import { fill, type Plates } from './plates.js'

/**
 * Fills its box, so a link that ends on the box ends on the mark.
 *
 * @param color - Blue for a mark that something is at or came through.
 */
export function drawMark(
  mark: Mark, box: Point & Pick<Rect, 'w' | 'h'>, { ordinary: p, look }: Plates, color = p.stroke, sample = false,
): string {
  const { x, y, w, h } = box
  const circle = (radius: number) => `cx="${x + w / 2}" cy="${y + h / 2}" r="${radius}"`
  const size = sample ? 'sample' : 'part'
  const by = sample ? 4 : 6
  switch (mark) {
    case 'start':
      return `<circle class="face" ${circle(w / 2)} ${fill(color)}/>`
    case 'end':
      return look.print.draw({
        tag: 'circle', geometry: circle(w / 2), box, size, by, face: p.face,
        line: { color, weight: look.line.rest + 0.25 },
      }, look.ground) + `<circle ${circle(w / 4)} ${fill(p.stroke)}/>`
    case 'choice':
      return `<g transform="translate(${x} ${y})">` + look.print.draw({
        tag: 'path', geometry: `d="${paths('diamond', w, h, look.corner.part)!.face}"`,
        box: { x: 0, y: 0, w, h }, size, by, face: p.tint, line: { color: p.stroke, weight: look.line.rest },
      }, look.ground) + '</g>'
    case 'fork':
    case 'join':
      return `<rect class="face" x="${x}" y="${y}" width="${w}" height="${h}" rx="${look.corner.row}" ${fill(color)}/>`
  }
}
