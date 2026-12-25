/** Writes a timeline from its places. */
import type { Picture } from '../../contract.js'
import { drawingOf, element, words } from '../drawing/elements.js'
import { arrowhead, plate, section, type Area } from '../drawing/print.js'
import { rolesOf } from '../drawing/roles.js'
import type { across } from './across.js'
import type { down } from './down.js'

type Layout = NonNullable<ReturnType<typeof across>> | ReturnType<typeof down>
type Label = { area: Area; lines: string[] }

function box({ area, lines }: Label, fill: string, label?: string) {
  const size = label ? 14 : 15
  const x = area.x + area.width / 2
  const y = area.y + area.height / 2 + size * (0.35 - (lines.length - 1) * 0.65)
  return plate(area, fill, label ? 'filled' : 'dark') +
    words(lines, x, y, { size, weight: label ? 400 : 600, anchor: 'middle', color: label ?? 'onPlate' })
}

function arrow(vertical: boolean, axis: number, start: number, end: number, stroke: string, width: number) {
  const line = vertical ? { x1: axis, y1: start, x2: axis, y2: end - 6 }
    : { x1: start, y1: axis, x2: end - 6, y2: axis }
  return element('line', { ...line, stroke, 'stroke-width': width }) +
    (vertical ? arrowhead(axis, end, 'down', stroke) : arrowhead(end, axis, 'right', stroke))
}

/** Prints the timeline over section outlines and behind the plates. */
export function markup(picture: Picture, layout: Layout) {
  const { groups, down, width, height, axis } = layout
  const role = rolesOf(picture)
  const stroke = role('lineColor').stroke
  let grounds = ''
  let outlines = ''
  let plates = ''
  let index = 0
  for (const group of groups) {
    const named = group.lines.length > 0
    const slot = named && !picture.options.disableMulticolor ? index++ % 12 : 0
    const fill = role('cScale' + slot).fill
    const label = role('cScaleLabel' + slot).fill
    if (named) {
      const parts = section(group.area, fill, group.lines, 'nameX' in group ? group.nameX : undefined)
      grounds += parts.ground
      outlines += parts.outline
    }
    for (const { period, events } of group.rows) {
      const { x, y, width, height } = period.area
      if (events.length) plates += down
        ? arrow(false, y + 16, x + width, events[0].area.x, stroke, 1.5)
        : arrow(true, x + width / 2, y + height, events[0].area.y, stroke, 1.5)
      plates += box(period, fill)
      for (const event of events) plates += box(event, fill, label)
    }
  }
  const first = groups[0].rows[0]?.period.area
  const start = first ? (down ? first.y : first.x) : 4
  const time = arrow(down, axis, start, (down ? height : width) - 3, stroke, 2)
  return drawingOf(width, height, grounds + outlines + time + plates)
}
