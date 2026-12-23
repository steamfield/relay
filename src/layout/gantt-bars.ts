/** Places what stands on a strip: a task's bar or diamond with its check, and the days off behind it. */
import type { Plan, PlanGeometry, PlanRow, Task } from '../contract.js'
import { dayLength, readDay } from '../plan-dates.js'
import { middleOf, scaleOf, type Axis } from './gantt-axis.js'

/** How high a bar is, and how wide and high a diamond. */
const markSize = 18
/** One day of a long plan is still wide enough to see. */
const leastBar = 8
/** Between a bar and its dates, on each side. */
const barInset = 1
const checkSize = 12
/** The narrowest bar with its check inside. */
const holdsCheck = 22
const besideBar = 5
/** Days off narrower than this for each day would be a fine stripe. */
const leastDay = 4

/** Puts the mark in the middle of its strip, over the task's dates. */
export function markOn(strip: PlanRow['strip'], axis: Axis, task: Task): Pick<PlanRow, 'bar' | 'check'> {
  const end = strip.x + strip.w
  const { x, w } = task.milestone ? diamondOver(strip, axis, task) : barOver(strip, axis, task)
  const bar = {
    x: Math.max(strip.x, Math.min(x, end - w)),
    y: strip.y + Math.round((strip.h - markSize) / 2),
    w,
    h: markSize,
  }
  if (task.status !== 'done') return { bar }
  return { bar, check: { x: checkX(bar, end, !!task.milestone), y: bar.y + (markSize - checkSize) / 2 } }
}

function diamondOver(strip: PlanRow['strip'], axis: Axis, { from }: Task) {
  const middle = scaleOf(axis, strip.x, strip.x + strip.w)(middleOf(from))
  return { x: Math.round(middle) - markSize / 2, w: markSize }
}

function barOver(strip: PlanRow['strip'], axis: Axis, { from, to }: Task) {
  const place = scaleOf(axis, strip.x, strip.x + strip.w)
  const x = Math.round(place(readDay(from)!)) + barInset
  return { x, w: Math.max(leastBar, Math.round(place(readDay(to)!)) - barInset - x) }
}

/** The left of a check: in the middle of the bar, or beside one too short for it, where the strip has room. */
function checkX({ x, w }: PlanRow['bar'], end: number, isMilestone: boolean) {
  if (!isMilestone && w >= holdsCheck) return x + Math.round((w - checkSize) / 2)
  const after = x + w + besideBar
  return after + checkSize <= end ? after : x - besideBar - checkSize
}

/** Places the days off that are inside the chart. Gives none when a day is too narrow to show them. */
export function daysOff({ off = [] }: Plan, axis: Axis, left: number, right: number): PlanGeometry['off'] {
  const [first, last] = [readDay(axis.first)!, readDay(axis.last)!]
  if (((right - left) * dayLength) / (last - first) < leastDay) return []
  const place = scaleOf(axis, left, right)
  return off.flatMap(({ from, to }) => {
    const x = Math.round(place(Math.max(first, readDay(from)!)))
    const w = Math.round(place(Math.min(last, readDay(to)!))) - x
    return w > 0 ? [{ x, w }] : []
  })
}
