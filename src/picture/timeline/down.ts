/** Places a timeline whose time runs down the page. */
import { wrapped } from '../drawing/measure.js'
import { sectionHead } from '../drawing/print.js'
import { eventsAt, periodAt, periodWidth, type Sections } from './plates.js'

/** Runs time through the middle of the period column, with section names clear of the line. */
export function down(sections: Sections, available: number) {
  const periods = sections.flatMap(section => section.periods)
  const width = Math.min(140, Math.max(58, ...periods.map(period => periodWidth(period.name))))
  const axis = 16 + width / 2
  const nameX = axis + 16
  const eventX = 16 + width + 36
  const eventWidth = Math.max(72, Math.min(420, available - eventX - 28))
  const right = periods.some(period => period.events.length) ? eventX + eventWidth
    : sections.some(section => section.name) ? nameX + 116 : 16 + width
  let cursor = 4
  const groups = sections.map(({ name, periods }) => {
    const y = cursor
    const lines = name ? wrapped(name, right - nameX, 14, 500) : []
    if (name) cursor += sectionHead(lines.length) + 4
    const rows = periods.map(({ name, events }) => {
      const period = periodAt(name, 16, cursor, width)
      const stack = eventsAt(events, eventX, cursor, eventWidth)
      const last = stack.at(-1)?.area
      cursor = Math.max(cursor + period.area.height, last ? last.y + last.height : cursor) + 18
      return { period, events: stack }
    })
    if (!rows.length) cursor += 18
    const area = { x: 4, y, width: right + 12, height: cursor - y }
    cursor += 16
    return { area, lines, nameX, rows }
  })
  return { groups, width: right + 28, height: cursor + 12, axis, down: true }
}
