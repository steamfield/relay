/** Prints a pie in layers so the offset fills never cover an outline. */
import type { DrawPicture } from '../drawing/contract.js'
import { drawingOf, element, words } from '../drawing/elements.js'
import { pair } from '../drawing/path.js'
import { rolesOf } from '../drawing/roles.js'
import { pieLayout } from './layout.js'

type Layout = ReturnType<typeof pieLayout>
type Slice = Layout['slices'][number]

function wedge({ cx, cy, radius, hole }: Layout, slice: Slice) {
  const { start, end, full } = slice
  const x = cx + slice.dx
  const y = cy + slice.dy
  const point = (r: number, angle: number) => pair(x + r * Math.cos(angle), y + r * Math.sin(angle))
  const arc = (r: number, clockwise: number, to: number) =>
    `A${pair(r, r)} 0 ${end - start > Math.PI ? 1 : 0},${clockwise} ${point(r, to)}`
  const ring = (r: number, direction: number) =>
    'M' + point(r, start) + arc(r, direction, 0.5 * Math.PI) + arc(r, direction, start) + 'Z'
  if (full) return ring(radius, 1) + (hole ? ring(hole, 0) : '')
  const outside = 'M' + point(radius, start) + arc(radius, 1, end)
  const inside = hole ? point(hole, end) + arc(hole, 0, start) : pair(x, y)
  return outside + 'L' + inside + 'Z'
}

function legend(layout: Layout, fills: string[], color: string, stroke: string) {
  const { x, key } = layout
  return key.rows.map((row, i) => {
    const y = layout.y + row.y
    const sample = { x, y, width: 30, height: 20 }
    return element('rect', { ...sample, fill: 'face' }) +
      element('rect', { ...sample, fill: fills[i], transform: 'translate(4,4)' }) +
      element('rect', { ...sample, fill: 'none', stroke, 'stroke-width': 1.25 }) +
      words(row.lines, x + 48, y + 15, { color, size: 15, weight: 600 }) +
      (row.value ? words([row.value], x + key.width, y + 15, { color, size: 14, anchor: 'end' }) : '')
  }).join('')
}

/**
 * Draws a pie from its resolved slices.
 * @throws {Error} For another kind or a pie with no positive slice.
 */
export const drawPie: DrawPicture = (picture, column) => {
  const { data, options } = picture
  if (data.kind !== 'pie') throw new Error('Expected pie slices.')
  const layout = pieLayout(data, options, column)
  const { slices, cx, cy, radius } = layout
  const role = rolesOf(picture)
  const fills = slices.map((_, i) => role('pie' + (i % 12 + 1)).fill)
  const stroke = role('pieStrokeColor').stroke
  let faces = ''
  let colors = ''
  let outlines = ''
  let shares = ''
  for (const [i, slice] of slices.entries()) {
    if (!slice.visible) continue
    const d = wedge(layout, slice)
    faces += element('path', { d, fill: 'face' })
    colors += element('path', { d, fill: fills[i], transform: 'translate(6,6)' })
    outlines += element('path', {
      d, fill: 'none', stroke, 'stroke-width': Number(options.pieStrokeWidth ?? 1.25), 'stroke-linejoin': 'round',
    })
    const label = slice.label
    if (label) shares += words([label.percent], cx + slice.dx + label.x, cy + slice.dy + label.y + 5,
      { color: 'ink', size: 15, weight: 600, anchor: 'middle' })
  }
  if (options.pieOuterStrokeWidth) outlines += element('circle', {
    cx, cy, r: radius, fill: 'none', stroke: role('pieOuterStrokeColor').stroke,
    'stroke-width': Number(options.pieOuterStrokeWidth),
  })
  const key = legend(layout, fills, role('pieLegendTextColor').fill, stroke)
  return drawingOf(layout.width, layout.height, faces + colors + outlines + shares + key)
}
