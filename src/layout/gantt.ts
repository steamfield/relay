/** Lays out a Gantt chart with arithmetic, without the engine. */
import { heading, oneLine } from '../contract.js'
import type { Box, Geometry, Group, Plan, PlanGeometry, PlanRow, PlanSection, View } from '../contract.js'
import type { Arrangement } from './fit.js'
import { axisOf, datesAlong, middleOf, scaleOf, type Axis } from './gantt-axis.js'
import { daysOff } from './gantt-bars.js'
import { closedSection, phoneStyle } from './gantt-phone.js'
import { textInset, wideStyle, type Item, type PlacedTask, type PlanStyle } from './gantt-wide.js'
import { textWidth } from './measure.mjs'
import { rowWidth } from './type.mjs'

/** The narrowest drawing with names beside the bars. */
const leastWide = 640
/** With more tasks than this the dates repeat below, and on a phone the sections open. */
const shortPlan = 12
/** The baseline of the dates, and from there to each row of names under them. */
const [datesY, nameStep] = [14, 20]
/** From a marker's line to its name, and between two names in one row. */
const [besideLine, betweenNames] = [5, 8]
/** From the last strip of a section to its outline. */
const underSection = 14
/** From the last section to the dates below it, and from there to the bottom. */
const [toDatesBelow, underDates] = [8, 6]

/** The outline of a section in the drawing, before its heading is placed. */
const [outlineX, headingY] = [1, 21]
/** Headings are drawn at 14 px, and `textWidth` measures 13. */
const headingWidth = (group: Group) => Math.ceil((textWidth(heading(group)) * 14) / 13)
const outlineWidth = ({ width, offset }: PlanStyle) => width - offset - 2 * outlineX

/** Places names beside the bars in a wide column, and above them in a narrow one. */
export function layoutGantt(view: View, width: number): Arrangement {
  const plan = view.plan!
  const axis = axisOf(plan)
  const isLong = plan.tasks.length > shortPlan
  const isWide = width >= leastWide
  const styleAt = (width: number) =>
    isWide ? wideStyle(plan, axis, width) : phoneStyle(plan, axis, width, isLong)
  const style = styleAt(Math.max(width, leastWidth(view, styleAt(width))))
  const { left, right } = style

  const top = placeTop(plan, axis, style)
  const { bottom, sections, ...placed } = placeSections(view, axis, style, top.bottom)
  const datesBelowY = bottom + toDatesBelow
  const geometry: Geometry = {
    width: style.width,
    height: isLong ? datesBelowY + underDates : bottom,
    solves: 0,
    boxes: placed.boxes,
    routes: [],
    groups: placed.groups,
    plan: {
      left,
      right,
      ...axis,
      dates: datesAlong(plan, axis, left, right),
      datesY,
      ...(isLong && { datesBelowY }),
      ...(top.todayY && { todayY: top.todayY }),
      markers: top.markers,
      off: daysOff(plan, axis, left, right),
      rows: placed.rows,
      ...(isLong && !isWide && { sections }),
    },
  }
  return { geometry, across: true, dense: false }
}

/** The width that holds the longest name of a section or a marker, because those have one line. */
function leastWidth({ groups, plan }: View, style: PlanStyle): number {
  const headings = groups.map((group) => headingWidth(group) + style.besideHeading)
  const markers = (plan!.markers ?? []).map(({ label }) => rowWidth(oneLine(label), true))
  return style.inset + textInset + Math.max(0, ...headings, ...markers) + style.width - style.right
}

/** A marker's name before it has a row. `from` and `to` are its left and right end. */
interface Flag {
  x: number
  text: string
  anchor: 'start' | 'end'
  from: number
  to: number
}

/** Puts a name to the right of its line, or to the left, or as far right as it goes when neither has room. */
function flagAt(x: number, text: string, { inset, right }: PlanStyle): Flag {
  const w = rowWidth(text, true)
  const after = x + besideLine
  if (after + w <= right) return { x, text, anchor: 'start', from: after, to: after + w }
  const before = x - besideLine
  if (before - w >= inset) return { x, text, anchor: 'end', from: before - w, to: before }
  return { x, text, anchor: 'start', from: right - w, to: right }
}

const crosses = (line: number, name: Flag) => line > name.from - besideLine && line < name.to + besideLine

/** Whether two names can have these rows. A line starts at its own name and goes down past the rows below. */
function isClear(a: Flag, aRow: number, b: Flag, bRow: number): boolean {
  if (aRow === bRow) return a.to + betweenNames <= b.from || b.to + betweenNames <= a.from
  return aRow < bRow ? !crosses(a.x, b) : !crosses(b.x, a)
}

type FlagRows = Map<Flag, number>

/** Gives each name, in this order, the first row where it's clear of the ones before it, or else a new one. */
function rowsInOrder(flags: Flag[]): FlagRows {
  const rows: FlagRows = new Map()
  for (const flag of flags) {
    const taken = [...rows]
    const count = Math.max(-1, ...rows.values()) + 1
    let row = 0
    while (row < count && !taken.every(([other, at]) => isClear(flag, row, other, at))) row++
    rows.set(flag, row)
  }
  return rows
}

/** How many names have the line of another marker through them. */
const crossed = (rows: FlagRows) =>
  [...rows].filter(([name, row]) => [...rows].some(([other, at]) => at < row && crosses(other.x, name))).length

/** Finds the rows with the fewest crossed names, and of those the fewest rows. */
function rowsOf(flags: Flag[]): FlagRows {
  // A line to the left of its name is best above the names after it, and one to the right above those before it.
  const facingRight = flags.filter(({ anchor }) => anchor === 'start').sort((a, b) => a.x - b.x)
  const facingLeft = flags.filter(({ anchor }) => anchor === 'end').sort((a, b) => b.x - a.x)
  const longestFirst = flags.toSorted((a, b) => b.to - b.from - (a.to - a.from))
  const orders = [[...facingRight, ...facingLeft], [...facingLeft, ...facingRight], longestFirst]
  const cost = (rows: FlagRows) => crossed(rows) * flags.length + Math.max(0, ...rows.values())
  return orders.map(rowsInOrder).reduce((best, rows) => (cost(rows) < cost(best) ? rows : best))
}

/** Places the names of markers under the dates, and a row for today's name under those. */
function placeTop(plan: Plan, axis: Axis, style: PlanStyle) {
  const place = scaleOf(axis, style.left, style.right)
  const flags = (plan.markers ?? []).map(({ label, at }) =>
    flagAt(Math.round(place(middleOf(at))), oneLine(label), style))
  const rows = rowsOf(flags)
  const markers: PlanGeometry['markers'] = flags.map((flag) => {
    const { x, text, anchor, from, to } = flag
    const y = datesY + nameStep * (rows.get(flag)! + 1)
    return { x, label: { x: anchor === 'start' ? from : to, y, text, anchor } }
  })
  const lastName = Math.max(datesY, ...markers.map(({ label }) => label.y))
  const hasToday = plan.today !== false && !plan.without
  const todayY = hasToday ? lastName + nameStep : undefined
  return { markers, todayY, bottom: (todayY ?? lastName) + style.underTop }
}

/** Every task with what its row says, in the order of the plan. */
function itemsOf({ nodes, edges, plan }: View): Item[] {
  const names = new Map(nodes.map(({ id, label }) => [id, oneLine(label)]))
  return nodes.map((node, i) => ({
    node,
    task: plan!.tasks[i],
    waits: edges.filter(({ to }) => to === node.id).map(({ from }) => names.get(from)!),
  }))
}

/** The box of a task goes around its whole row, so an outline for focus does too. */
function boxOf({ row, h, subtitle }: PlacedTask, y: number, { inset, right }: PlanStyle): Box {
  const text = { titleY: row.name.y - y, lines: row.name.lines, subtitle, detailY: h, details: [], rows: [] }
  return { id: row.id, x: inset, y, w: right - inset, h, ...text }
}

/** Places the sections under each other, after the tasks that have none. */
function placeSections(view: View, axis: Axis, style: PlanStyle, top: number) {
  const items = itemsOf(view)
  const rows = new Map<string, PlanRow>()
  const boxes = new Map<string, Box>()
  const groups: Geometry['groups'] = []
  const sections: PlanSection[] = []
  let y = top
  for (const group of [null, ...view.groups]) {
    const own = items.filter(({ node }) => node.group === (group?.id ?? null))
    if (!own.length) continue
    const start = y
    if (group) y += style.heading
    for (const item of own) {
      const placed = style.place(item, y)
      rows.set(item.node.id, placed.row)
      boxes.set(item.node.id, boxOf(placed, y, style))
      y += placed.h + style.between
    }
    y -= style.between
    if (group) {
      y += underSection
      groups.push(outlineOf(group, start, y - start, style))
    }
    y += style.offset + style.apart
    const tasks = own.map(({ task }) => task)
    const open = !group || tasks.some(({ status }) => status === 'active')
    const closed = closedSection(tasks, view.plan!, axis, start, style)
    sections.push({ group: group?.id ?? null, top: start, bottom: y, open, closed })
  }
  const inOrder = <T>(placed: Map<string, T>) => view.nodes.map(({ id }) => placed.get(id)!)
  return { rows: inOrder(rows), boxes: inOrder(boxes), groups, sections, bottom: y }
}

function outlineOf(group: Group, y: number, h: number, style: PlanStyle): Geometry['groups'][number] {
  return {
    id: group.id,
    x: outlineX,
    y,
    w: outlineWidth(style),
    h,
    headingX: style.inset + textInset,
    headingY: y + headingY,
    headingWidth: headingWidth(group),
  }
}
