/** Check the compiler's chosen measurements without bringing font tables or ELK into the reader. */
import type { Box, Content, Geometry, Part, Point, View } from '../contract.js'
import { linkEnds } from '../groups.js'
import { labelLine, messageLine, onOutline } from '../outline.js'
import { check, id, list, nullable, number, optional, record, same, text } from './check.js'
import { longLabel, type Limits } from '../limits.js'
import { mark } from './views.js'

/** A place along one axis, in CSS pixels. */
export const position = number(0, 65536, false)
const extent = number(0.01, 65536, false)
/** The fields of a place. */
export const point = { x: position, y: position }
/** The fields of a named size. */
export const rect = { id, w: extent, h: extent }
/** Text as it was broken into lines for drawing. */
export const lines = list(text(longLabel), longLabel)
/** Fields of the text and rows inside a box. */
export const content = {
  ...rect,
  titleY: position,
  lines,
  subtitle: lines,
  detailY: position,
  details: list(record({ text: text(40), lines }), 160),
  rows: list(record({ id, y: position, h: extent, lines }), 6),
  ownerLines: optional(list(record({ id: nullable(id), lines }), 24, 1)),
  ownerY: optional(position),
}
/** Fields of a link's path and its text. */
export const routeFields = (limits: Limits) => ({
  key: text(32768),
  points: list(record(point), 512, 2),
  label: nullable(record({ ...point, lines: optional(list(text(longLabel), limits.labelLines, 2)) })),
  messages: optional(list(record({ ...point, step: id, lines, width: position }), 40)),
  distances: list(number(0, 50000000, false), 512, 2),
})
/** Physical coordinates use CSS pixels. Bound every dimension and point before arithmetic. */
export const geometryFields = (limits: Limits) => ({
  width: extent,
  height: extent,
  solves: number(0, 5),
  boxes: list(record({ ...content, ...point, content: optional(record(content)) }), limits.parts, 1),
  groups: list(
    record({
      ...rect,
      ...point,
      headingX: position,
      headingY: position,
      headingWidth: limits.unnamedGroups ? position : extent,
      ...(limits.unnamedGroups && { listed: mark }),
    }),
    limits.groups,
  ),
  routes: list(record(routeFields(limits)), limits.links),
})

function rendered(lines: string[], original: string) {
  const bare = (text: string) => text.normalize('NFC').replace(/\s/g, '')
  return bare(lines.join('')) === bare(original)
}

/** Whether prepared lines are the original text with every break its author wrote. Wrapping can only add breaks. */
export function keepsBreaks(written: string[], original: string) {
  // Joined again for every line, so blanks go first.
  const lines = written.map((line) => line.replace(/\s/g, ''))
  let next = 0
  return (
    original.split('\n').every((written) => {
      const first = next
      while (next < lines.length && !rendered(lines.slice(first, next), written)) next++
      return rendered(lines.slice(first, next), written)
    }) && next === lines.length
  )
}

/** @param small - Whether the drawing has room for names only, so a box may leave its subtitle out. */
function checkContent(box: Content, part: Part, nodes: Map<string, Part>, at: string, small = false) {
  const named = part.mark ? !box.lines.length : keepsBreaks(box.lines, part.label)
  check(box.id === part.id && box.titleY <= box.h && named, at + '.lines')
  check((small && !box.subtitle.length) || keepsBreaks(box.subtitle, part.subtitle), at + '.subtitle')
  check(box.rows.length === part.rows.length, at + '.rows')
  for (const [i, row] of box.rows.entries()) {
    const neighbor = nodes.get(row.id)
    check(
      neighbor && row.id === part.rows[i] && row.y + row.h <= box.h && rendered(row.lines, neighbor.label),
      at + '.rows',
    )
  }
  same(
    box.details.map((d) => d.text),
    new Set(part.details),
    at + '.details',
  )
  for (const detail of box.details)
    check(box.detailY <= box.h && rendered(detail.lines, detail.text), at + '.details')
  const owners = part.owners.length ? ['', ...part.owners] : []
  same(box.ownerLines?.map((o) => o.id ?? '') ?? [], new Set(owners), at + '.ownerLines')
  check((box.ownerY !== undefined) === !!owners.length, at + '.ownerY')
  for (const owner of box.ownerLines ?? []) {
    const label = owner.id ? 'Locked by ' + nodes.get(owner.id)?.label : 'Free'
    check(box.ownerY! <= box.h && rendered(owner.lines, label), at + '.ownerLines')
  }
}

function checkDistances(route: Geometry['routes'][number], layout: Geometry, at: string) {
  check(route.distances.length === route.points.length && route.distances[0] === 0, at)
  let distance = 0
  for (const [i, point] of route.points.entries()) {
    check(point.x <= layout.width && point.y <= layout.height, at + '.points')
    if (i === 0) continue
    const prior = route.points[i - 1]
    const length = Math.hypot(point.x - prior.x, point.y - prior.y)
    distance += length
    check(
      length > 0 && Math.abs(route.distances[i] - distance) < 1e-6,
      at + '.distances',
      'Inconsistent route distance.',
    )
  }
}

/** @throws Invalid on missing targets, inconsistent text, invalid route samples or a link that misses an end. */
export function checkGeometry(layout: Geometry, view: View, at: string) {
  const nodes = new Map(view.nodes.map((n) => [n.id, n]))
  const edges = new Map(view.edges.map((e) => [e.id, e]))
  same(
    layout.boxes.map((b) => b.id),
    new Set(nodes.keys()),
    at + '.boxes',
  )
  same(
    layout.groups.map((g) => g.id),
    new Set(view.groups.map((g) => g.id)),
    at + '.groups',
  )
  same(
    layout.routes.map((r) => r.key),
    // A plan says what waits for what in words, and draws no link.
    new Set(layout.plan ? [] : edges.keys()),
    at + '.routes',
  )
  for (const box of [...layout.boxes, ...layout.groups])
    check(box.x + box.w <= layout.width && box.y + box.h <= layout.height, at, 'Outside the prepared layout.')
  const named = new Set(view.groups.filter((group) => group.label).map((group) => group.id))
  for (const group of layout.groups)
    check(
      named.has(group.id) === group.headingWidth > 0 &&
        group.headingX >= group.x &&
        group.headingX + group.headingWidth <= group.x + group.w &&
        group.headingY >= group.y &&
        group.headingY <= group.y + group.h,
      at + '.groups',
    )
  for (const [i, box] of layout.boxes.entries()) {
    const part = nodes.get(box.id)!
    const where = at + '.boxes[' + i + ']'
    checkContent(box, part, nodes, where, !!layout.sequence?.names)
    if (box.content) {
      check(part.shape === 'diamond' && box.content.w <= box.w && box.content.h <= box.h, where)
      checkContent(box.content, part, nodes, where + '.content')
    }
  }
  const names = linkEnds(view)
  const areas = new Map([...layout.groups, ...layout.boxes].map((area) => [area.id, area]))
  const meets = (point: Point, end: string) =>
    onOutline(nodes.get(end)?.shape ?? 'square', areas.get(end)!, point)
  const lineHeight = view.type === 'sequence' ? messageLine : labelLine
  for (const [i, route] of layout.routes.entries()) {
    const { from, to, label: written } = edges.get(route.key)!
    check(!!route.label === !!written, at + '.routes')
    if (route.label) {
      const { x, y, lines = [] } = route.label
      check(x <= layout.width && y + lineHeight * Math.max(0, lines.length - 1) <= layout.height, at + '.routes')
      check(lines.length ? keepsBreaks(lines, written) : !written.includes('\n'), at + '.routes')
    }
    const here = at + '.routes[' + i + ']'
    const notes = new Map(route.messages?.map((note) => [note.step, note]))
    check(notes.size === (route.messages?.length ?? 0), at + '.messages')
    for (const step of view.story?.steps ?? []) {
      const t = step.timed.flatMap((p) => p.transfers).findLast((t) => t.key === route.key)
      const note = notes.get(step.id)
      if (t?.label) {
        check(note, at + '.messages')
        if (note.y) {
          check(
            note.width > 0 &&
              note.x - note.width / 2 >= 6 &&
              note.x + note.width / 2 <= layout.width - 6 &&
              note.y >= 16 &&
              note.y + 6 <= layout.height,
            at + '.messages',
          )
        } else check(note.width === 0, at + '.messages')
        const keyed = names.get(t.from) + ' → ' + names.get(t.to) + t.label
        check(
          note.y
            ? note.lines.length === 1 && note.lines[0] === t.label
            : note.x === 0 && rendered(note.lines, keyed),
          at + '.messages',
        )
        notes.delete(step.id)
      }
    }
    check(!notes.size, at + '.messages')
    checkDistances(route, layout, here)
    // A message ends on a lifeline or a bar, which the check on a sequence knows about.
    check(
      view.type === 'sequence' || (meets(route.points[0], from) && meets(route.points.at(-1)!, to)),
      here,
      'Route misses its target.',
    )
  }
}
