/** A long plan on a phone: several windows on one drawing, in sections that open without a script. */
import type { Diagram, Geometry, PlanSection } from '../contract.js'
import { stripGround, taskMark } from './gantt-bars.js'
import { planLegend } from './gantt-legend.js'
import type { TaskAddresses } from './gantt-links.js'
import { aboveSections, dateRow, sectionName, taskRows } from './gantt.js'
import { lookOf, type Prints } from './look.js'
import { escape, text } from './text.js'
import { platesFor, stroke, type Plates } from './plates.js'

interface Frame {
  x: number
  w: number
  top: number
  bottom: number
}

/** Shows a part of the drawing at its own place, so everything in it keeps the coordinates of layout. */
function cut({ x, w, top, bottom }: Frame, markup: string, attributes = '') {
  const height = bottom - top
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" direction="ltr" ${attributes} width="${w}" height="${height}" viewBox="${x} ${top} ${w} ${height}" font-family="system-ui, sans-serif" xml:space="preserve">` +
    markup + '</svg>'
  )
}

/** Points down. The stylesheet turns it over when the section is open. */
function chevron(x: number, y: number, p: Plates['ordinary']) {
  return `<g transform="translate(${x} ${y})"><path class="relay-chevron" d="M-5 -3L0 3L5 -3" fill="none" ${stroke(p.ink)} stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/></g>`
}

/** The one line and one bar under the name of a closed section. */
function summed({ closed }: PlanSection, plan: NonNullable<Geometry['plan']>, p: Plates['ordinary']) {
  const { when, strip } = closed
  return (
    stripGround(strip, plan, p) +
    taskMark(closed, closed, p) +
    when.lines.map((line, i) => text(line, when.x, when.y + i * 18, p.muted)).join('')
  )
}

function folding(
  view: Diagram,
  geometry: Geometry,
  section: PlanSection,
  addresses: TaskAddresses,
  p: Plates['ordinary'],
) {
  const plan = geometry.plan!
  const { id, label, nodes } = view.groups.find((group) => group.id === section.group)!
  const area = geometry.groups.find((group) => group.id === id)!
  const end = area.y + area.h
  // What is under the name starts at the first task, open or closed.
  const nameEnd = geometry.boxes.find((box) => nodes.includes(box.id))!.y
  const frame = (top: number, bottom: number) => ({ x: area.x, w: area.w, top, bottom })
  const name =
    `<g data-group="${escape(id)}">${sectionName(view, area, p)}` +
    chevron(plan.right - 8, area.headingY - 4, p) + '</g>'
  const around = `margin:${area.y - section.top}px 0 ${section.bottom - end}px ${area.x}px;width:${area.w}px`
  return (
    `<details class="relay-section" style="${around}"${section.open ? ' open' : ''}><summary>` +
    `<span class="relay-hidden">${escape(label + ', ' + section.closed.when.lines.join(' '))}</span>` +
    cut(frame(area.y, nameEnd), name) +
    cut(frame(nameEnd, nameEnd + section.closed.height), summed(section, plan, p), 'class="relay-closed"') +
    `</summary>${cut(frame(nameEnd, end), taskRows(view, geometry, nodes, addresses, p))}</details>`
  )
}

/**
 * Writes the element that stands for the compact drawing when its geometry has `sections`.
 * @param id - The ID of the figure it belongs to.
 * @param prints - The prints of the themes it can draw.
 * @param addresses - Where its tasks lead.
 */
export function sectioned(
  view: Diagram,
  id: string,
  mode: 'light' | 'dark',
  prints: Prints,
  addresses: TaskAddresses = new Map(),
): string {
  const geometry = view.layouts.compact
  const { width, height } = geometry
  const plan = geometry.plan!
  const sections = plan.sections!
  const plates = platesFor(lookOf(view, mode, prints))
  const p = plates.ordinary
  const frame = (top: number, bottom: number) => ({ x: 0, w: width, top, bottom })
  const loose = view.nodes.filter((task) => !view.groups.some((group) => group.nodes.includes(task.id)))
  const parts = sections.map((section) =>
    section.group === null
      ? cut(frame(section.top, section.bottom), taskRows(view, geometry, loose.map((task) => task.id), addresses, p))
      : folding(view, geometry, section, addresses, p))
  const key = planLegend(view, 'compact', plates, 0, height, width)
  const below = (plan.datesBelowY === undefined ? '' : dateRow(plan, plan.datesBelowY, p)) + key.markup
  const drawn =
    cut(frame(0, sections[0].top), aboveSections(plan, p)) +
    parts.join('') +
    cut(frame(sections.at(-1)!.bottom, height + key.height), below)
  return (
    `<div id="${id}:compact" data-layout="compact" class="relay-sections" dir="ltr" style="width:${width}px">` +
    // The figure's text version has the links for the keyboard.
    drawn.replaceAll('<a href=', '<a tabindex="-1" href=') + '</div>'
  )
}
