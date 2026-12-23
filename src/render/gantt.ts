/** Draws a Gantt chart. Every place comes from layout. */
import { heading, insideText } from '../contract.js'
import type { Box, Diagram, Geometry, Part, PlanGeometry, PlanRow } from '../contract.js'
import type { Draw } from './drawing.js'
import { isStacked, stripGround, taskMark, timeLines } from './gantt-bars.js'
import { planLegend } from './gantt-legend.js'
import { taskLink, type TaskAddresses } from './gantt-links.js'
import { glyphs } from './glyphs.js'
import { offset } from './grounds.js'
import { escape, text } from './ink.js'
import { linked } from './parts.js'
import { stroke, type Plates } from './plates.js'

type Ink = Plates['ordinary']
const lineHeight = 18
/** Follows the last word of a task that leads somewhere. The blank keeps the two on one line. */
const arrow = '\u00a0→'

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
  const today = plan.todayY === undefined ? '' : `<g data-today="name" data-y="${plan.todayY}"></g>`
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

/** Says what a task opens, on the line that layout keeps free at the bottom of its box. */
function opener(words: string, x: number, bottom: number, p: Ink) {
  const y = bottom - 15
  const icon = `<path transform="translate(${x} ${y - 13})" d="${glyphs.inside}" fill="none" ${stroke(p.action)} stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
  return icon + text(words, x + 23, y, p.action, 650)
}

/** Says what a task changes. Layout keeps room after the last word, so the arrow moves nothing. */
function changesLines({ lines, x, y }: NonNullable<PlanRow['changes']>, leads: boolean, p: Ink) {
  const words = leads ? [...lines.slice(0, -1), lines.at(-1) + arrow] : lines
  return column(words, x, y, (line, x, y) =>
    text(line, x, y, leads ? p.action : p.muted, 650, 13, 'class="relay-changes"'))
}

/** The focus ring of a linked row, which the stylesheet colors. It stands clear of the words, as wide as the gaps allow. */
const ring = ({ x, y, w, h }: Box) =>
  `<rect class="relay-ring" x="${x - 5}" y="${y - 4}" width="${w + 9}" height="${h + 8}" rx="4" fill="none" pointer-events="none"/>`

/**
 * The words of a task, over a face the size of its row for the pointer and a button. The link of a task that leads
 * somewhere holds the face too, so a click on the strip or the bar under it follows the link.
 */
function taskWords(task: Part, box: Box, row: PlanRow, addresses: TaskAddresses, p: Ink) {
  const { name, subtitle, when, changes } = row
  const leads = !!changes && addresses.has(task.id)
  // A bar under way at the end of the plan has its slab 4 px past the row.
  const reach = leads ? 4 : 0
  const words =
    `<rect class="face" x="${box.x}" y="${box.y}" width="${box.w + reach}" height="${box.h}" fill="none"${leads ? ' pointer-events="all"' : ''}/>` +
    linked(task, column(name.lines, name.x, name.y, (line, x, y) => text(line, x, y, p.ink, 650, 15))) +
    (subtitle ? column(box.subtitle, subtitle.x, subtitle.y, (line, x, y) => text(line, x, y, p.muted)) : '') +
    column(when.lines, when.x, when.y, (line, x, y) =>
      text(line, x, y, p.muted, 400, 13, `text-anchor="${when.anchor}"`)) +
    (changes ? changesLines(changes, leads, p) : '') +
    (task.inside ? opener(insideText(task.inside), name.x, box.y + box.h, p) : '')
  const said = !changes ? words
    : leads ? taskLink(addresses, task.id, ring(box) + words, ' tabindex="-1"')
    : `<g data-task="${escape(task.id)}">${words}</g>`
  return `<g data-node="${escape(task.id)}">${said}</g>`
}

/** Draws some of a plan's tasks. The strips come first, so every line in them passes behind the bars. */
export function taskRows(
  view: Diagram,
  { boxes, plan }: Geometry,
  ids: string[],
  addresses: TaskAddresses,
  p: Ink,
): string {
  const geometry = plan!
  const stacked = isStacked(geometry)
  const shown = view.nodes.flatMap((task, i) =>
    ids.includes(task.id) ? [{ task, facts: view.plan!.tasks[i], row: geometry.rows[i], box: boxes[i] }] : [])
  const last = geometry.rows.at(-1)!.strip
  return (
    shown.map(({ row }) => stripGround(row.strip, geometry, p)).join('') +
    (stacked ? '' : timeLines(geometry, last.y + last.h, p)) +
    shown.map(({ facts, row }) => taskMark(facts, row, p)).join('') +
    shown.map(({ task, box, row }) => taskWords(task, box, row, addresses, p)).join('')
  )
}

/**
 * Returns what draws a whole plan with every section open. Nothing in it plays, so there is only one picture.
 * @param addresses - Where its tasks lead. A drawing without a figure has nowhere to lead.
 */
export const plans = (addresses: TaskAddresses = new Map()): Draw => (view, _frame, layout, plates) => {
  const geometry = view.layouts[layout]
  const plan = geometry.plan!
  const p = plates.ordinary
  return {
    markup:
      sections(view, geometry, p) +
      aboveSections(plan, p) +
      taskRows(view, geometry, view.nodes.map(({ id }) => id), addresses, p) +
      (plan.datesBelowY === undefined ? '' : dateRow(plan, plan.datesBelowY, p)),
    height: geometry.height,
    legend: (left, top, width) => planLegend(view, layout, plates, left, top, width),
  }
}
