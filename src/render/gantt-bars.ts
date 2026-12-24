/** Draws what stands on a plan's strips: bars, diamonds, days off and the lines of markers. */
import type { Geometry, PlanGeometry, Point, Rect, Task } from '../contract.js'
import { marks } from './glyphs.js'
import { offset } from './grounds.js'
import { fill, stroke, type Color, type Plates } from './plates.js'

/** Where something is. The bars and strips of a plan have no IDs of their own. */
type Place = Omit<Rect, 'id'>

/** From the baseline of a name up to the top of its letters. */
const capHeight = 10
/** From the baseline of a name to the line below it. */
const underName = 6
/** Space above a section heading's baseline for its letters and a small gap. */
const aboveHeading = 16

/** Whether each name stands above its strip, as on a phone, instead of beside it. */
export const isStacked = ({ rows }: PlanGeometry) => rows[0].when.anchor === 'start'

function check(x: number, y: number, color: Color) {
  return `<path transform="translate(${x} ${y})" d="${marks.done}" fill="none" ${stroke(color)} stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
}

function diamond({ x, y, w, h }: Place, color: Color) {
  const [middle, center] = [y + h / 2, x + w / 2]
  return `<path d="M${x} ${middle}L${center} ${y}L${x + w} ${middle}L${center} ${y + h}Z" ${fill(color)}/>`
}

function bar({ status, critical }: Pick<Task, 'status' | 'critical'>, { x, y, w, h }: Place, p: Plates['ordinary']) {
  const shape = `x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(4, w / 2)}"`
  const line = (color: Color) => `${stroke(color)} stroke-width="${critical ? 3 : 1.25}"`
  if (status === 'active') return offset('rect', shape, 4, p.action, p.face, line(p.action), true)
  return `<rect ${shape} ${fill(status === 'done' ? p.tint : p.face)} ${line(p.stroke)}/>`
}

/** Draws one task's bar or diamond, and its check when it's done. */
export function taskMark(
  task: Pick<Task, 'status' | 'critical' | 'milestone'>,
  row: { bar: Place; check?: Point },
  p: Plates['ordinary'],
): string {
  const mark = task.milestone ? diamond(row.bar, p.stroke) : bar(task, row.bar, p)
  return mark + (row.check ? check(row.check.x, row.check.y, p.done) : '')
}

/**
 * Draws the line of each marker, and an empty place for today's, which says where it starts and ends. A page's
 * script fills it in.
 *
 * @param top - Where to resume the lines. Without it each starts beside or below its own name.
 */
function timeLines(
  { markers, todayY }: PlanGeometry,
  bottom: number,
  p: Plates['ordinary'],
  top?: number,
): string {
  const lines = markers
    .map(({ x, label }) => {
      const beside = label.anchor === 'start' ? label.x > x : label.x < x
      const start = top ?? label.y + (beside ? -capHeight : underName)
      return `<path d="M${x} ${start}V${bottom}" fill="none" ${stroke(p.stroke)} stroke-width="1.5" stroke-dasharray="5 4"/>`
    })
    .join('')
  if (todayY === undefined) return lines
  return lines + `<g data-today="line" data-top="${top ?? todayY + underName}" data-bottom="${bottom}"></g>`
}

/** Leaves a gap wherever a heading reaches the strips. Today can fall anywhere along their width. */
export function wideLines(plan: PlanGeometry, groups: Geometry['groups'], p: Plates['ordinary']): string {
  const last = plan.rows.at(-1)!.strip
  let top: number | undefined
  let lines = ''
  for (const { headingX, headingWidth, headingY } of groups) {
    if (headingX + headingWidth < plan.left) continue
    lines += timeLines(plan, headingY - aboveHeading, p, top)
    top = headingY + underName
  }
  return lines + timeLines(plan, last.y + last.h, p, top)
}

/** Draws the paper a bar stands on, with its days off. When names are above the strips, so are the time lines. */
export function stripGround({ x, y, w, h }: Place, plan: PlanGeometry, p: Plates['ordinary']): string {
  const off = plan.off.map((days) => `<rect x="${days.x}" y="${y}" width="${days.w}" height="${h}" ${fill(p.tint)}/>`)
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" ${fill(p.paper)}/>` +
    off.join('') +
    (isStacked(plan) ? timeLines(plan, y + h, p, y) : '')
  )
}
