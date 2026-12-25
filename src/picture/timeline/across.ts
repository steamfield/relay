/** Places a timeline whose time runs to the right, and measures the plates both directions share. */
import type { PictureData } from '../../contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'
import { sectionHead } from '../drawing/print.js'

/** The sections in reading order, including any periods before the first heading. */
export type Sections = Extract<PictureData, { kind: 'timeline' }>['sections']

/** Measures a period with room on either side of a four-digit year. */
export const periodWidth = (name: string) => Math.max(58, Math.ceil(wordsWidth(name, 15, 600)) + 16)

/** Places a period at its natural height before aligning it with its row. */
export function periodAt(name: string, x: number, y: number, width: number) {
  const lines = wrapped(name, width - 16, 15, 600)
  return { area: { x, y, width, height: 32 + (lines.length - 1) * 19.5 }, lines }
}

/** Stacks events below one another, leaving room for their offset fills. */
export function eventsAt(events: string[], x: number, y: number, width: number) {
  return events.map(event => {
    const lines = wrapped(event, width - 12, 14)
    const height = 32 + (lines.length - 1) * 18.2
    const area = { x, y, width, height }
    y += height + 10
    return { area, lines }
  })
}

function columns(sections: Sections, available: number) {
  const groups = sections.map(({ name, periods }) => {
    const widths = periods.map(({ events }) =>
      Math.min(150, Math.max(116, ...events.map(event => Math.ceil(wordsWidth(event, 14)) + 12))))
    if (!widths.length) widths.push(116)
    return { name, periods, widths }
  })
  const widths = groups.flatMap(group => group.widths)
  // Each group has 10 px before its first column and 12 after its last.
  const room = available - 10 - groups.length * 22 - widths.length * 10
  let spare = room - widths.reduce((sum, width) => sum + width, 0)
  if (spare < 0) return
  let left = widths.length
  for (const width of widths.sort((a, b) => b - a)) {
    if (width + spare / left <= 180) break
    spare -= 180 - width
    left--
  }
  const share = left ? Math.floor(spare / left) : 180
  return groups.map(group => ({ ...group, widths: group.widths.map(w => Math.min(180, w + share)) }))
}

/** Aligns periods on one line, or leaves the drawing to the vertical layout when columns won't fit. */
export function across(sections: Sections, available: number) {
  const columnsByGroup = columns(sections, available)
  if (!columnsByGroup) return
  let cursor = 4
  let top = 4
  let height = 32
  const groups = columnsByGroup.map(({ name, periods, widths }) => {
    const x = cursor
    const width = widths.reduce((sum, w) => sum + w + 10, 12)
    const lines = name ? wrapped(name, width - 24, 14, 500) : []
    top = Math.max(top, 4 + sectionHead(lines.length) + (name ? 16 : 0))
    cursor += 10
    const rows = periods.map(({ name, events }, i) => {
      const period = periodAt(name, cursor, 0, Math.min(widths[i], periodWidth(name)))
      height = Math.max(height, period.area.height)
      const stack = eventsAt(events, cursor, 0, widths[i])
      cursor += widths[i] + 10
      return { period, events: stack }
    })
    cursor = x + width + 10
    return { area: { x, y: 4, width, height: 0 }, lines, rows }
  })
  let bottom = top + height
  for (const { rows } of groups) for (const { period, events } of rows) {
    period.area.y = top
    period.area.height = height
    for (const { area } of events) {
      area.y += top + height + 28
      bottom = Math.max(bottom, area.y + area.height)
    }
  }
  for (const group of groups) group.area.height = bottom + 12
  return { groups, width: cursor + 6, height: bottom + (top > 4 ? 26 : 10), axis: top + height / 2, down: false }
}
