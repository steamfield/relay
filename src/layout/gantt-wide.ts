/** Places a task with its name and dates on the left and its strip on the right. */
import type { Changes, Part, Plan, PlanRow, Task } from '../contract.js'
import { changesWords, dateWords } from '../plan-words.js'
import type { Axis } from './gantt-axis.js'
import { markOn } from './gantt-bars.js'
import { measureBox, rowWidth, wrapRow } from './type.mjs'

/** A task with what its row says. */
export interface Item {
  node: Part
  task: Task
  /** The names of the tasks it waits for. */
  waits: string[]
}
/** A task's row in the drawing, and what only its box has. */
export interface PlacedTask {
  row: PlanRow
  /** How high the row is, with room at the bottom for the line that says what the task opens. */
  h: number
  /** The subtitle in lines, 18 px apart from the place in `row`. */
  subtitle: string[]
}
/** The sizes that differ between a wide drawing and a phone, and how each places a task. */
export interface PlanStyle {
  width: number
  /** The edges of every strip. */
  left: number
  right: number
  /** The left edge of a row. Its text starts 2 px further in. */
  inset: number
  /** How far the ground of a section is offset. */
  offset: number
  /** From the last name at the top to the first section. */
  underTop: number
  /** From the top of a section to its first task. */
  heading: number
  /** What a heading keeps free at its right. */
  besideHeading: number
  /** Between two tasks. */
  between: number
  /** From the ground of one section to the next section. */
  apart: number
  /** Places a task with the top of its row at `y`. */
  place(item: Item, y: number): PlacedTask
}

/** From one line of text to the next, in a name and under it. */
export const lineStep = 18
/** From the last line to the baseline of what the task opens, and from there to the bottom, as in any part. */
export const [toOpener, underOpener] = [19, 15]
/** From the left edge of a row to its text. */
export const textInset = 2

/** The names take this much, or this share of a smaller drawing. */
const [namesWidth, namesShare] = [384, 0.36]
/** Dates wider than this break before "to". */
const widestDates = 140
const besideStrip = 14
const [firstLine, underLast, leastRow] = [20, 10, 30]
const betweenNameAndDates = 12
/** With less room than this beside its dates, a name has them under it. */
const leastName = 64
/** Measuring adds 1 px to every text. */
const guard = 1
/** A name and its dates are both measured with a guard, and can come half a pixel closer than their gap. */
const slack = 2 * guard + 0.5

/** Breaks a task's name into lines. */
export function wrapName(node: Part, room: number): string[] {
  // `measureBox` keeps 28 px of a part's width free beside its name.
  return measureBox({ ...node, subtitle: '', inside: null }, new Map(), room + 28).lines
}

/** Breaks the line about what a task changes, with room at its end for the arrow. */
export function wrapChanges(changes: Changes, room: number): string[] {
  const lines: string[] = wrapRow(changesWords(changes) + '\u00a0→', room, true)
  const last = lines.pop()!.replace(/\u00a0?→$/, '')
  return last ? [...lines, last] : lines
}

/** The ways to write a task's dates: on one line unless that is too wide, or broken before "to". */
function datesOf(task: Task, plan: Plan): string[][] {
  const words = dateWords(task, plan, { short: true })
  const breaks = words.indexOf(' to ')
  if (breaks < 0) return [[words]]
  const broken = [words.slice(0, breaks), words.slice(breaks + 1)]
  return rowWidth(words) - guard > widestDates ? [broken] : [[words], broken]
}

/** Wraps a name in the room these dates leave beside it, or gives it the whole width with the dates under it. */
function nameBeside(node: Part, dates: string[], whole: number) {
  const room = whole - betweenNameAndDates - Math.max(...dates.map((line) => rowWidth(line))) + slack
  const areBeside = room >= leastName
  const name = wrapName(node, areBeside ? room : whole)
  const datesAt = areBeside ? 0 : name.length
  const datesEnd = datesAt + dates.length
  return { name, dates, datesAt, datesEnd, room, lines: Math.max(name.length, datesEnd) }
}

/** The sizes of a drawing at least 640 px wide. */
export function wideStyle(plan: Plan, axis: Axis, width: number): PlanStyle {
  const style = {
    width,
    left: Math.min(namesWidth, Math.round(namesShare * width)),
    right: width - 25,
    inset: 14,
    offset: 9,
    underTop: 10,
    heading: 34,
    besideHeading: 0,
    between: 8,
    apart: 12,
  }
  return { ...style, place: (item, y) => placeBeside(item, y, plan, axis, style) }
}

/** Finds how many lines the name, the dates and what is under them take. All of them share one grid. */
function linesOf({ node, task }: Item, plan: Plan, left: number, x: number) {
  const whole = left - besideStrip - x
  const choices = datesOf(task, plan).map((dates) => nameBeside(node, dates, whole))
  const { room, ...beside } = choices.reduce((best, next) => (next.lines < best.lines ? next : best))
  const { name, datesEnd } = beside
  const subtitle: string[] = node.subtitle ? wrapRow(node.subtitle, whole) : []
  const changes = task.changes ? wrapChanges(task.changes, whole) : []
  const widths = [...subtitle.map((line) => rowWidth(line)), ...changes.map((line) => rowWidth(line, true))]
  const widest = Math.max(0, ...widths)
  const underName = widest > room ? Math.max(name.length, datesEnd) : name.length
  return { ...beside, subtitle, changes, underName }
}

function placeBeside(item: Item, y: number, plan: Plan, axis: Axis, sizes: Omit<PlanStyle, 'place'>): PlacedTask {
  const { left, right, inset } = sizes
  const { node, task } = item
  const x = inset + textInset
  const { name, dates, datesAt, datesEnd, subtitle, changes, underName } = linesOf(item, plan, left, x)
  const lineAt = (line: number) => y + firstLine + lineStep * line
  const changesAt = underName + subtitle.length
  const last = firstLine + lineStep * (Math.max(changesAt + changes.length, datesEnd) - 1)
  const h = node.inside ? last + toOpener + underOpener : Math.max(leastRow, last + underLast)
  const strip = { x: left, y, w: right - left, h }
  const row: PlanRow = {
    id: node.id,
    name: { x, y: lineAt(0), lines: name },
    ...(subtitle.length && { subtitle: { x, y: lineAt(underName), text: node.subtitle } }),
    when: { x: left - besideStrip, y: lineAt(datesAt), lines: dates, anchor: 'end' },
    ...(changes.length && { changes: { x, y: lineAt(changesAt), lines: changes } }),
    strip,
    ...markOn(strip, axis, task),
  }
  return { row, h, subtitle }
}
