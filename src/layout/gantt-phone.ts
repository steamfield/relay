/** Places a task with its name above a strip as wide as the drawing, and says what a closed section shows. */
import type { Plan, PlanRow, PlanSection, Task } from '../contract.js'
import { spanOf } from '../plan-dates.js'
import { dateWords, markWords, sectionWords, waitingWords } from '../plan-words.js'
import type { Axis } from './gantt-axis.js'
import { markOn } from './gantt-bars.js'
import {
  lineStep, textInset, toOpener, underOpener, wrapChanges, wrapName,
  type Item, type PlacedTask, type PlanStyle,
} from './gantt-wide.js'
import { wrapRow } from './type.mjs'

const stripHeight = 28
/** From the top of a row to its name, from the name to the smaller text, and from the last line to the strip. */
const [firstLine, underName, aboveStrip] = [14, 19, 11]
/** How far the arrow after "Changes …" can pass the strip. It's still 9 px from the outline. */
const pastStrip = 4
/** In a closed section, from its heading to the words and from the strip to the outline. */
const [closedLine, underClosed] = [9, 12]

/** The sizes of a drawing narrower than 640 px. `opens` says that its sections open, so each has a chevron. */
export function phoneStyle(plan: Plan, axis: Axis, width: number, opens: boolean): PlanStyle {
  const style = {
    width,
    left: 12,
    right: width - 20,
    inset: 12,
    offset: 6,
    underTop: 12,
    heading: 38,
    besideHeading: opens ? 24 : 0,
    between: 18,
    apart: 10,
  }
  return { ...style, place: (item, y) => placeAbove(item, y, plan, axis, style) }
}

/** "11 to 22 January, under way", or what a task that hasn't started waits for. */
function whenWords({ task, waits }: Item, plan: Plan): string {
  const after = task.status ? markWords[task.status] : waits.length && waitingWords(waits)
  return dateWords(task, plan) + (after ? ', ' + after : '')
}

function placeAbove(item: Item, y: number, plan: Plan, axis: Axis, sizes: Omit<PlanStyle, 'place'>): PlacedTask {
  const { left, right, inset } = sizes
  const { node, task } = item
  const x = inset + textInset
  const room = right - x
  const name = wrapName(node, room)
  const nameY = y + firstLine
  let next = nameY + lineStep * (name.length - 1) + underName
  const take = (lines: string[]) => {
    const at = { x, y: next }
    next += lineStep * lines.length
    return at
  }
  const subtitle: string[] = node.subtitle ? wrapRow(node.subtitle, room) : []
  const subtitleAt = take(subtitle)
  const when: string[] = wrapRow(whenWords(item, plan), room)
  const whenAt = take(when)
  const changes = task.changes ? wrapChanges(task.changes, room + pastStrip) : []
  const changesAt = take(changes)
  const strip = { x: left, y: next - lineStep + aboveStrip, w: right - left, h: stripHeight }
  const row: PlanRow = {
    id: node.id,
    name: { x, y: nameY, lines: name },
    ...(subtitle.length && { subtitle: { ...subtitleAt, text: node.subtitle } }),
    when: { ...whenAt, lines: when, anchor: 'start' },
    ...(changes.length && { changes: { ...changesAt, lines: changes } }),
    strip,
    ...markOn(strip, axis, task),
  }
  const h = strip.y + strip.h - y + (node.inside ? toOpener + underOpener : 0)
  return { row, h, subtitle }
}

function statusOf(tasks: Task[]): Task['status'] {
  if (tasks.every(({ status }) => status === 'done')) return 'done'
  return tasks.some(({ status }) => status === 'active') ? 'active' : undefined
}

/** One line and one bar for all the tasks of a section whose top is at `top`. */
export function closedSection(
  tasks: Task[],
  plan: Plan,
  axis: Axis,
  top: number,
  style: PlanStyle,
): PlanSection['closed'] {
  const { left, right, inset, heading } = style
  const x = inset + textInset
  const lines: string[] = wrapRow(sectionWords(tasks, plan), right - x)
  const y = top + heading + closedLine
  const strip = { x: left, y: y + lineStep * (lines.length - 1) + aboveStrip, w: right - left, h: stripHeight }
  const status = statusOf(tasks)
  return {
    height: strip.y + strip.h + underClosed - top - heading,
    when: { x, y, lines },
    strip,
    ...markOn(strip, axis, { id: '', ...spanOf(tasks, plan), status }),
    ...(status && { status }),
  }
}
