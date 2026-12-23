/** Draws a Gantt chart. Every place comes from layout. */
import { heading, insideText } from '../contract.js'
import type { Box, Diagram, Geometry, Part, PlanGeometry, PlanRow } from '../contract.js'
import type { Draw } from './drawing.js'
import { isStacked, stripGround, taskMark, timeLines } from './gantt-bars.js'
import { planLegend } from './gantt-legend.js'
import { glyphs } from './glyphs.js'
import { offset } from './grounds.js'
import { escape, text } from './ink.js'
import { linked } from './parts.js'
import { stroke, type Plates } from './plates.js'

type Ink = Plates['ordinary']
const lineHeight = 18
const capHeight = 10

function column(words: string[], x: number, y: number, draw: (line: string, x: number, y: number) => string) {
  return words.map((line, i) => draw(line, x, y + i * lineHeight)).join('')
}

/** Draws one row of dates. A long plan has a second one under it. */
export function dateRow({ dates }: PlanGeometry, y: number, p: Ink): string {
  return dates.map(({ x, label }) => text(label, x, y, p.muted)).join('')
}

/** Draws what is above the first section: the dates, the names of markers and an empty place for today's name. */
export function aboveSections(plan: PlanGeometry, p: Ink): string {
  const names = plan.markers.map(({ label: { x, y, text: name, anchor } }) =>
    text(name, x, y, p.heading, 650, 13, `text-anchor="${anchor}"`))
  const today = plan.todayY === undefined ? '' : '<g data-today="name"></g>'
  return dateRow(plan, plan.datesY, p) + names.join('') + today
}

/** Draws the name of a section. */
export function sectionName(view: Diagram, { id, headingX, headingY }: Geometry['groups'][number], p: Ink): string {
  return text(heading(view.groups.find((group) => group.id === id)!), headingX, headingY, p.heading, 650, 14)
}

function sections(view: Diagram, { groups, plan }: Geometry, p: Ink) {
  const slip = isStacked(plan!) ? 6 : 9
  return groups.map((area) => {
    const shape = `x="${area.x}" y="${area.y}" width="${area.w}" height="${area.h}" rx="7"`
    const frame = offset('rect', shape, slip, p.workGround, undefined, stroke(p.border))
    return `<g data-group="${escape(area.id)}">${frame}${sectionName(view, area, p)}</g>`
  }).join('')
}

/** Says what a task opens, under its last line of words, or under the strip when those lines end at it. */
function opener(words: string, { name, subtitle, when, changes, strip }: PlanRow, stacked: boolean, p: Ink) {
  const endOf = ({ y, lines }: { y: number; lines: string[] }) => y + (lines.length - 1) * lineHeight
  const ends = [endOf(name), subtitle?.y ?? 0, changes ? endOf(changes) : 0, stacked ? endOf(when) : 0]
  const next = Math.max(...ends) + lineHeight
  const y = stacked && next > strip.y ? strip.y + strip.h + lineHeight : next
  const icon = `<path transform="translate(${name.x} ${y - 13})" d="${glyphs.inside}" fill="none" ${stroke(p.action)} stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
  return icon + text(words, name.x + 23, y, p.action, 650)
}

/** The words of a task, over a face the size of its row for the pointer, a button and the focus ring. */
function taskWords(task: Part, box: Box, row: PlanRow, stacked: boolean, p: Ink) {
  const { name, subtitle, when, changes } = row
  return (
    `<g data-node="${escape(task.id)}">` +
    `<rect class="face" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="none"/>` +
    linked(task, column(name.lines, name.x, name.y, (line, x, y) => text(line, x, y, p.ink, 650, 15))) +
    (subtitle ? text(subtitle.text, subtitle.x, subtitle.y, p.muted) : '') +
    column(when.lines, when.x, when.y, (line, x, y) =>
      text(line, x, y, p.muted, 400, 13, `text-anchor="${when.anchor}"`)) +
    (changes ? column(changes.lines, changes.x, changes.y, (line, x, y) => text(line, x, y, p.action, 650)) : '') +
    (task.inside ? opener(insideText(task.inside), row, stacked, p) : '') +
    '</g>'
  )
}

/** Draws some of a plan's tasks. The strips come first, so every line in them passes behind the bars. */
export function taskRows(view: Diagram, { boxes, plan }: Geometry, ids: string[], p: Ink): string {
  const geometry = plan!
  const stacked = isStacked(geometry)
  const shown = view.nodes.flatMap((task, i) =>
    ids.includes(task.id) ? [{ task, facts: view.plan!.tasks[i], row: geometry.rows[i], box: boxes[i] }] : [])
  const [first, last] = [geometry.rows[0].strip, geometry.rows.at(-1)!.strip]
  // A marker's name is beside the top of its line, so the line starts as high as the name does.
  const top = Math.min(first.y, ...geometry.markers.map(({ label }) => label.y - capHeight), geometry.todayY ?? first.y)
  return (
    shown.map(({ row }) => stripGround(row.strip, geometry, p)).join('') +
    (stacked ? '' : timeLines(geometry, top, last.y + last.h, p)) +
    shown.map(({ facts, row }) => taskMark(facts, row, p)).join('') +
    shown.map(({ task, box, row }) => taskWords(task, box, row, stacked, p)).join('')
  )
}

/** Draws a whole plan with every section open. Nothing in it plays, so there is only one picture. */
export const plans: Draw = (view, _frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const plan = geometry.plan!
  const p = plates.ordinary
  return {
    markup:
      sections(view, geometry, p) +
      aboveSections(plan, p) +
      taskRows(view, geometry, view.nodes.map(({ id }) => id), p) +
      (plan.datesBelowY === undefined ? '' : dateRow(plan, plan.datesBelowY, p)),
    height: geometry.height,
    legend: (left, top, width) => planLegend(view, layout, plates, left, top, width),
  }
}
