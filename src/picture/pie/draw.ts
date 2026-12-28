/** Prints a pie in layers so the offset fills never cover an outline. */
import type { DrawPicture } from '../drawing/contract.js'
import { drawingOf, element, words } from '../drawing/elements.js'
import { pair } from '../drawing/path.js'
import { layers } from '../drawing/print.js'
import { rolesOf } from '../drawing/roles.js'
import { pieLayout } from './layout.js'

type Layout = ReturnType<typeof pieLayout>
type Slice = Layout['slices'][number]

/** The path of a slice, or of a whole ring without a cut. */
function wedge({ cx, cy, radius, hole }: Layout, slice: Slice) {
  const { start, end, full } = slice
  const x = cx + slice.dx
  const y = cy + slice.dy
  const point = (r: number, angle: number) => pair(x + r * Math.cos(angle), y + r * Math.sin(angle))
  const arc = (r: number, from: number, to: number): string => {
    // Rounding can put both ends of a nearly full turn in one place, and an arc between them isn't drawn.
    const middle = (from + to) / 2
    if (Math.abs(to - from) > Math.PI) return arc(r, from, middle) + arc(r, middle, to)
    return `A${pair(r, r)} 0 0,${to > from ? 1 : 0} ${point(r, to)}`
  }
  const outside = 'M' + point(radius, start) + arc(radius, start, end)
  const inside = hole ? point(hole, end) + arc(hole, end, start) : pair(x, y)
  if (full) return outside + 'Z' + (hole ? 'M' + inside + 'Z' : '')
  return outside + 'L' + inside + 'Z'
}

function legend(layout: Layout, fills: string[], color: string, stroke: string) {
  const { x, key } = layout
  return key.rows.map((row, i) => {
    const y = layout.y + row.y
    const print = layers('sample', fills[i])
    const sample = { x, y, width: 30, height: 20 }
    return element('rect', { ...sample, fill: 'face', print: print.face }) +
      element('rect', { ...sample, fill: fills[i], print: print.color, transform: 'translate(4,4)' }) +
      element('rect', { ...sample, fill: 'none', print: print.line, stroke, 'stroke-width': 1.25 }) +
      words(row.lines.filter(Boolean), x + 48, y + 15, { color, size: 15, weight: 600 }) +
      (row.percent ? words([row.percent], x + 48 + row.after, y + 15 + (row.lines.length - 1) * 19.5, { color, size: 15 }) : '') +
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
  const fills = slices.map((_, i) => role('pie' + (i % 12 + 1)))
  const stroke = role('pieStrokeColor')
  let faces = ''
  let colors = ''
  let outlines = ''
  let shares = ''
  for (const [i, slice] of slices.entries()) {
    if (!slice.visible) continue
    const print = layers('slice', fills[i])
    const d = wedge(layout, slice)
    faces += element('path', { d, fill: 'face', print: print.face })
    colors += element('path', { d, fill: fills[i], print: print.color, transform: 'translate(6,6)' })
    outlines += element('path', {
      d, print: print.line, fill: 'none', stroke,
      'stroke-width': Number(options.pieStrokeWidth ?? 1.25), 'stroke-linejoin': 'round',
    })
    const label = slice.label
    if (label) shares += words([label.percent], cx + slice.dx + label.x, cy + slice.dy + label.y + 5,
      { color: 'ink', size: 15, weight: 600, anchor: 'middle' })
  }
  if (options.pieOuterStrokeWidth) outlines += element('circle', {
    cx, cy, r: radius, fill: 'none', stroke: role('pieOuterStrokeColor'),
    'stroke-width': Number(options.pieOuterStrokeWidth),
  })
  const key = legend(layout, fills, role('pieLegendTextColor'), stroke)
  return drawingOf(layout.width, layout.height, faces + colors + outlines + shares + key)
}
