/** Checks the strips, bars and phone sections against the tasks and dates in a Gantt chart. */
import type { Diagram, Geometry, Plan, PlanGeometry, PlanRow, Task } from '../contract.js'
import { dayLength, readDay, spanOf } from '../plan-dates.js'
import { changesWords } from '../plan-words.js'
import { check, id, list, nullable, number, oneOf, optional, record, text, type Rule } from './check.js'
import { geometryFields, keepsBreaks, point, position } from './geometry.js'
import { ganttLimits } from '../limits.js'
import { flag } from './views.js'

/** The most lines an author can put across the plan. */
export const mostMarkers = 8
/** Days off can extend to the ends of the weeks and months around a century of tasks. */
export const mostIntervals = 101 * 366
/** A task can wait for 59 others, and each name of 80 wide characters can take six lines on a phone. */
const mostWaitingLines = 512
const barHeight = 18
const minWidth = 8
const extent = number(1, 65536)
const rect = record({ ...point, w: extent, h: extent })
const track = { strip: rect, bar: rect, check: optional(record(point)) }
const words = { ...point, lines: list(text(256), 256, 1) }
const anchor = oneOf('start', 'end')
const row = record({
  id,
  name: record({ ...point, lines: list(text(80), 80, 1) }),
  subtitle: optional(record({ ...point, text: text(40) })),
  when: record({ ...point, lines: list(text(256), mostWaitingLines, 1), anchor }),
  changes: optional(record(words)),
  ...track,
})
const section = record({
  group: nullable(id),
  top: position,
  bottom: position,
  open: flag,
  closed: record({
    height: extent,
    when: record(words),
    ...track,
    status: optional(oneOf('done', 'active')),
  }),
})

/**
 * Reads the drawing of a plan, including the one-line summaries for closed sections.
 *
 * @throws Invalid if a drawing has missing, unknown or malformed fields.
 */
export const ganttGeometry: Rule<Geometry> = record({
  ...geometryFields(ganttLimits),
  plan: record({
    left: position,
    right: position,
    first: text(23),
    last: text(23),
    dates: list(record({ x: position, label: text(80) }), 1024, 1),
    datesY: position,
    datesBelowY: optional(position),
    todayY: optional(position),
    markers: list(record({ x: position, label: record({ ...point, text: text(80), anchor }) }), mostMarkers),
    off: list(record({ x: position, w: extent }), mostIntervals),
    rows: list(row, ganttLimits.parts, 1),
    sections: optional(list(section, ganttLimits.groups + 1, 1)),
  }),
})

const near = (actual: number, expected: number) => Math.abs(actual - expected) <= 1

function scale({ left, right, first, last }: PlanGeometry, plan: Plan, at: string) {
  const start = readDay(first)
  const end = readDay(last)
  check(start !== undefined && first.length === (plan.times ? 23 : 10), at + '.first')
  check(end !== undefined && end > start && last.length === first.length, at + '.last')
  const day = (right - left) / ((end - start) / dayLength)
  const x = (date: string) => left + ((readDay(date)! - start) / dayLength) * day
  // A key date or a marker stands at its moment, or in the middle of a whole day.
  return { x, middle: (date: string) => x(date) + (date.length === 10 ? day / 2 : 0), day }
}

type Scale = ReturnType<typeof scale>

function checkAxis(drawing: PlanGeometry, plan: Plan, { x, middle, day }: Scale, at: string) {
  const { left, right, todayY, markers, off } = drawing
  check((todayY !== undefined) === (!plan.without && plan.today !== false), at + '.todayY')
  check(markers.length === (plan.markers?.length ?? 0), at + '.markers')
  for (const [i, marker] of markers.entries()) {
    const written = plan.markers![i]
    const here = at + '.markers[' + i + ']'
    check(marker.label.text === written.label, here + '.label')
    check(marker.x >= left && marker.x <= right && near(marker.x, middle(written.at)), here + '.x')
  }
  const visible = day < 4 ? [] : (plan.off ?? []).filter(
    ({ from, to }) => from < drawing.last && to > drawing.first,
  )
  check(off.length === visible.length, at + '.off')
  for (const [i, band] of off.entries()) {
    const here = at + '.off[' + i + ']'
    const { from, to } = visible[i]
    check(band.x >= left && near(band.x, Math.max(left, x(from))), here + '.x')
    check(band.x + band.w <= right && near(band.x + band.w, Math.min(right, x(to))), here + '.w')
  }
}

type Track = Pick<PlanRow, 'strip' | 'bar'>

function checkTrack({ strip, bar }: Track, drawing: PlanGeometry, at: string) {
  const { left, right } = drawing
  check(strip.x === left && strip.w === right - left, at + '.strip')
  check(bar.h === barHeight && bar.h <= strip.h, at + '.bar.h')
  check(near(bar.y, strip.y + (strip.h - bar.h) / 2), at + '.bar.y')
  check(bar.x >= left && bar.x + bar.w <= right, at + '.bar.x')
}

function checkBar(
  row: Track,
  task: Pick<Task, 'from' | 'to' | 'milestone'>,
  drawing: PlanGeometry,
  { x, middle }: Scale,
  at: string,
) {
  const { left, right, first, last } = drawing
  const { from, to, milestone } = task
  const { bar } = row
  checkTrack(row, drawing, at)
  check(from >= first && to <= last && (from.length !== 10 || from < last), at + '.bar')
  if (milestone) {
    const start = Math.max(left, Math.min(right - barHeight, middle(from) - barHeight / 2))
    check(bar.w === barHeight && near(bar.x, start), at + '.bar')
    return
  }
  // Both ends are inset a pixel. A short task near the right edge moves left to fit.
  const start = Math.min(x(from) + 1, right - minWidth)
  const end = Math.max(start + minWidth, x(to) - 1)
  check(near(bar.x, start) && bar.w >= minWidth && near(bar.x + bar.w, end), at + '.bar')
}

function checkRows(view: Diagram, layout: Geometry, axis: Scale, at: string) {
  const drawing = layout.plan!
  check(drawing.rows.length === view.nodes.length, at)
  let bottom = 0
  for (const [i, row] of drawing.rows.entries()) {
    const node = view.nodes[i]
    const task = view.plan!.tasks[i]
    const here = at + '[' + i + ']'
    check(row.id === task.id, here + '.id')
    check(keepsBreaks(row.name.lines, node.label), here + '.name')
    check((row.subtitle?.text ?? '') === node.subtitle, here + '.subtitle')
    const changed = task.changes && changesWords(task.changes)
    check(changed ? !!row.changes && keepsBreaks(row.changes.lines, changed) : !row.changes, here + '.changes')
    check(!!row.check === (task.status === 'done'), here + '.check')
    check(row.strip.y >= bottom, here + '.strip')
    bottom = row.strip.y + row.strip.h
    check(bottom <= layout.height, here + '.strip')
    checkBar(row, task, drawing, axis, here)
  }
}

function checkSections(view: Diagram, layout: Geometry, axis: Scale, at: string) {
  const drawing = layout.plan!
  const { sections, rows } = drawing
  // A long name can make a phone's drawing wider than 640 px, so its width doesn't say which one it is.
  const needed = rows[0].when.anchor === 'start' && rows.length > 12
  check(!!sections === needed, at)
  if (!sections) return
  const groups: (string | null)[] = view.groups.map(({ id }) => id)
  if (view.nodes[0].group === null) groups.unshift(null)
  check(sections.length === groups.length, at)
  const boxes = new Map(layout.boxes.map((box) => [box.id, box]))
  let next = 0
  for (const [i, section] of sections.entries()) {
    const here = at + '[' + i + ']'
    const { top, bottom, group, closed } = section
    check(group === groups[i] && bottom > top && bottom <= layout.height, here)
    if (i) check(top === sections[i - 1].bottom, here + '.top')
    const first = next
    while (next < rows.length && view.nodes[next].group === group) {
      const { strip, id } = rows[next++]
      const box = boxes.get(id)!
      check(box.y >= top && box.y + box.h <= bottom, here)
      check(strip.y >= top && strip.y + strip.h <= bottom, here)
    }
    check(next > first, here)
    const tasks = view.plan!.tasks.slice(first, next)
    check(section.open === (group === null || tasks.some((task) => task.status === 'active')), here + '.open')
    if (group !== null) {
      const status = tasks.every((task) => task.status === 'done') ? 'done' : section.open ? 'active' : undefined
      check(closed.status === status && !!closed.check === (status === 'done'), here + '.closed.status')
      const heading = layout.groups.find(({ id }) => id === group)!
      check(heading.y >= top && heading.y + heading.h <= bottom, here)
      const span = spanOf(tasks, view.plan!)
      checkBar(closed, span, drawing, axis, here + '.closed')
      check(closed.strip.y >= top && closed.strip.y + closed.strip.h <= bottom, here + '.closed')
    }
  }
  check(next === rows.length, at)
}

/**
 * Checks each width against the same plan and date range.
 *
 * @throws Invalid if a row, section or calendar disagrees with the plan.
 */
export function checkDrawings(view: Diagram) {
  const plan = view.plan!
  const { wide, compact } = view.layouts
  check(wide.plan!.first === compact.plan!.first && wide.plan!.last === compact.plan!.last, '$.layouts')
  for (const [width, layout] of Object.entries(view.layouts)) {
    const drawing = layout.plan!
    const at = '$.layouts.' + width + '.plan'
    check(drawing.left < drawing.right && drawing.right <= layout.width, at + '.right')
    const axis = scale(drawing, plan, at)
    checkAxis(drawing, plan, axis, at)
    checkRows(view, layout, axis, at + '.rows')
    checkSections(view, layout, axis, at + '.sections')
  }
}
