/** The boxes and message samples that only a sequence adds to its key. */
import { heading, oneLine, type Diagram, type Geometry, type Group, type SequenceItem } from '../contract.js'
import { partsWithin } from '../groups.js'
import { messageLine } from '../outline.js'
import { ground } from '../color/jobs.js'
import { messageHead, messageScale } from './ends.js'
import { arrow, sample, wrap } from './legend.js'
import { fill, own, stroke, type Plates } from './plates.js'
import { deferred } from './routes.js'
import { escape, text } from './text.js'

const labels = {
  message: ['message', 56],
  reply: ['reply', 34],
  open: ['without waiting', 96],
  busy: ['busy', 32],
} as const
type Message = keyof typeof labels

/** Whether a participant is marked busy, at any depth. */
function hasBar(items: SequenceItem[]): boolean {
  return items.some((item) => {
    if (item.type === 'busy') return item.on
    if (item.type === 'ground') return hasBar(item.items)
    return item.type === 'block' && item.branches.some((branch) => hasBar(branch.items))
  })
}

function symbol(entry: Message, { ordinary: p, look }: Plates) {
  if (entry === 'busy') {
    const weight = look.line.rest
    return `<path d="M15 -3V23" ${stroke(p.border)} stroke-width="${weight}"/>` +
      `<rect x="11" y="2" width="8" height="16" ${fill(p.face)} ${stroke(p.stroke)} stroke-width="${weight}"/>`
  }
  const open = entry === 'open'
  const color = open ? p.laterLine : p.stroke
  const end = open ? 'open' : 'arrow'
  const scale = messageScale(end, look.link.head)
  const head = messageHead(end, { x: 30, y: 10 }, { x: 0, y: 10 }, color, p.paper)
  return arrow(color, look.link.rest, scale, entry === 'reply', head, open ? 1 : 7)
}

function messages(view: Diagram, plates: Plates) {
  const entries: Message[] = []
  if (view.edges.some((e) => e.style === 'dotted' && !deferred(view, e))) entries.push('reply')
  if (view.edges.some((e) => deferred(view, e))) entries.push('open')
  if (entries.length) entries.unshift('message')
  if (hasBar(view.sequence!.items)) entries.push('busy')
  return entries.map((entry) => {
    const [label, room] = labels[entry]
    return { markup: symbol(entry, plates) + text(label, 40, 15, plates.ordinary.heading), width: 40 + room }
  })
}

/** Lists the members of a box whose names are staggered and can't be framed, or whose own name doesn't fit. */
function boxEntry(view: Diagram, group: Group, { ordinary: p, look }: Plates, room: number) {
  const ids = partsWithin(view.groups, group.id)
  const members = view.nodes.filter((n) => ids.includes(n.id)).map((n) => oneLine(n.label)).join(', ')
  const lines = wrap(group.label ? heading(group) + ': ' + members : members, room - 40)
  const color = own(group.paint?.fill, p[ground(group, view)])
  const mark = sample(look, { color, line: { color: own(group.paint?.line, p.border), weight: look.line.area } })
  const words = lines.map((line, i) => text(line, 40, 15 + i * messageLine, p.heading)).join('')
  return { markup: mark + words, height: 28 + (lines.length - 1) * messageLine }
}

type Position = { x: number; y: number; room: number }

/** Lists the sequence boxes a phone or a short frame cannot name, with their own swatches. */
export function boxEntries(view: Diagram, geometry: Geometry, plates: Plates, { x, y, room }: Position) {
  const staggered = geometry.sequence?.names === 'staggered'
  const unnamed = geometry.groups.filter(({ listed }) => listed).map(({ id }) => id)
  let markup = '', height = 0
  for (const group of view.groups) {
    if (!staggered && !unnamed.includes(group.id)) continue
    const entry = boxEntry(view, group, plates, room)
    const at = `translate(${x} ${y + height})`
    markup += `<g data-group="${escape(group.id)}" transform="${at}">${entry.markup}</g>`
    height += entry.height
  }
  return { markup, height, messages: messages(view, plates) }
}

/** How the sequence renderer adds its boxes to the key. */
export type BoxKey = (position: Position) => ReturnType<typeof boxEntries>
