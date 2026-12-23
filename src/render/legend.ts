import { heading, oneLine } from '../contract.js'
import type { Diagram, Group, SequenceGeometry, SequenceItem } from '../contract.js'
import { partsWithin } from '../groups.js'
import { messageLine } from '../outline.js'
import { messageHead } from './ends.js'
import { escape, text } from './ink.js'
import { ground, job, offset } from './parts.js'
import { fill, stroke, type Color, type Plates } from './plates.js'
import { deferred } from './routes.js'

// Fixed words need no measuring. Each width leaves room for a wide system font at 13 px.
const labels = {
  message: ['message', 56],
  reply: ['reply', 34],
  open: ['without waiting', 96],
  busy: ['busy', 32],
  gateway: ['routes traffic', 86],
  service: ['does work', 66],
  decision: ['decides', 50],
  store: ['keeps data', 70],
  later: ['background work', 106],
  external: ['someone else’s', 96],
  main: ['main path', 64],
  deferred: ['without waiting', 98],
} as const
type Entry = keyof typeof labels

/** Whether a participant is marked busy, at any depth. */
function hasBar(items: SequenceItem[]): boolean {
  return items.some((item) => {
    if (item.type === 'busy') return item.on
    if (item.type === 'ground') return hasBar(item.items)
    return item.type === 'block' && item.branches.some((branch) => hasBar(branch.items))
  })
}

/** List only what this drawing uses, and stay silent when every part is the same ordinary kind. */
function entries(view: Diagram): Entry[] {
  const jobs = new Set(view.nodes.map(job))
  const heavy = view.edges.filter((e) => e.heavy).length
  const special: Entry[] = []
  if (jobs.has('store')) special.push('store')
  if (jobs.has('later')) special.push('later')
  if (view.nodes.some((n) => n.kind === 'external')) special.push('external')
  if (jobs.has('gateway')) special.unshift('gateway')
  if (view.type === 'sequence') {
    const messages: Entry[] = []
    if (view.edges.some((e) => e.style === 'dotted' && !deferred(view, e))) messages.push('reply')
    if (view.edges.some((e) => deferred(view, e))) messages.push('open')
    if (messages.length) messages.unshift('message')
    if (hasBar(view.sequence!.items)) messages.push('busy')
    return [...messages, ...special]
  }
  if (!special.length) return []
  const usual: Entry[] = []
  if (view.nodes.some((n) => n.kind === 'service' && !['diamond', 'note'].includes(n.shape) && !job(n) && !n.outside))
    usual.push('service')
  if (view.nodes.some((n) => n.shape === 'diamond')) usual.push('decision')
  special.splice(jobs.has('gateway') ? 1 : 0, 0, ...usual)
  if (heavy && heavy < view.edges.length) special.push('main')
  if (view.edges.some((e) => deferred(view, e))) special.push('deferred')
  return special
}

function swatch(entry: Entry, { ordinary: p, plate }: Plates, story: boolean) {
  const line = `${stroke(p.stroke)} stroke-width="1.25"`
  const box = 'width="30" height="20" rx="3"'
  const drum = 'd="M0 4C0 -1 30 -1 30 4V17c0 5 -30 5 -30 0Z"'
  const arrow = (color: Color, style: string) =>
    `<path d="M0 10H23" fill="none" ${stroke(color)} ${style}/><path d="M30 10l-8 -4.5v9Z" ${fill(color)}/>`
  switch (entry) {
    case 'gateway':
      return `<g>${offset('rect', box, 4, p.gateway, plate.face, `${stroke(plate.stroke)} stroke-width="1.25"`, true)}</g>`
    case 'later':
      return offset('rect', box, 4, p.later, p.face, line, story)
    case 'store':
      return (
        offset('path', drum, 4, p.store, p.face, line, story) + `<path fill="none" ${line} d="M0 4c0 5 30 5 30 0"/>`
      )
    case 'decision':
      return `<path class="face" ${fill(story ? p.face : p.tint)} ${line} d="M0 10L15 0L30 10L15 20Z"/>`
    case 'service':
      return `<rect class="face" ${fill(p.face)} ${line} ${box}/>`
    case 'external':
      return (
        `<rect class="face" ${fill(p.face)} ${line} ${box}/>` +
        `<path fill="none" ${stroke(p.hatch)} d="M2 9L9 2M2 16L16 2M6 18L22 2M13 18L28 3M20 18L28 10"/>`
      )
    case 'message':
    case 'reply':
    case 'open': {
      const open = entry === 'open'
      const color = open ? p.laterLine : p.stroke
      const dash = entry === 'reply' ? ' stroke-dasharray="4 5" stroke-linecap="round"' : ''
      return (
        `<path d="M0 10H${open ? 29 : 23}" fill="none" ${stroke(color)} stroke-width="1.5"${dash}/>` +
        messageHead(open ? 'open' : 'arrow', { x: 30, y: 10 }, { x: 0, y: 10 }, color, p.paper)
      )
    }
    case 'busy':
      return (
        `<path d="M15 -3V23" ${stroke(p.border)} stroke-width="1.25"/>` +
        `<rect x="11" y="2" width="8" height="16" ${fill(p.face)} ${line}/>`
      )
    case 'main':
      return arrow(p.ink, 'stroke-width="2"')
    case 'deferred':
      return arrow(p.laterLine, 'stroke-width="1.5" stroke-dasharray="4 5" stroke-linecap="round"')
  }
}

/** Room for one character at 13 px in a wide system font. The renderer has no font tables to measure with. */
function roomOf(character: string) {
  if (/[\u1100-\uffff]|\p{Extended_Pictographic}/u.test(character)) return 19
  if (/[MW@%mw]/.test(character)) return 13
  return /[\p{Lu}\d]/u.test(character) ? 10 : 7.5
}

/** Breaks between words, and inside one that is wider than the room. */
function wrap(words: string, room: number) {
  const lines: string[] = []
  let line = ''
  const size = (value: string) => [...value].reduce((sum, character) => sum + roomOf(character), 0)
  for (const word of words.split(' ')) {
    if (line && size(line + ' ' + word) > room) {
      lines.push(line)
      line = ''
    }
    line += (line && ' ') + word
    while (size(line) > room) {
      const characters = [...line]
      while (size(characters.join('')) > room) characters.pop()
      lines.push(characters.join(''))
      line = line.slice(characters.join('').length)
    }
  }
  return [...lines, line]
}

/** Lists the members of a box whose names are staggered and can't be framed, or whose own name doesn't fit. */
function boxEntry(view: Diagram, group: Group, { ordinary: p }: Plates, room: number) {
  const ids = partsWithin(view.groups, group.id)
  const members = view.nodes.filter((n) => ids.includes(n.id)).map((n) => oneLine(n.label)).join(', ')
  const lines = wrap(group.label ? heading(group) + ': ' + members : members, room - 40)
  const box = 'width="30" height="20" rx="3"'
  const sample = offset('rect', box, 4, p[ground(group, view)], undefined, stroke(p.border))
  const words = lines.map((line, i) => text(line, 40, 15 + i * messageLine, p.heading)).join('')
  return { markup: sample + words, height: 28 + (lines.length - 1) * messageLine }
}

/**
 * Draw the key below the map in the map's own shapes, wrapping to its width.
 *
 * @param names - How a sequence shows its names on a phone. Left out for any other drawing.
 * @param unnamed - The boxes of a sequence whose own name isn't on their frame.
 */
export function legend(
  view: Diagram,
  plates: Plates,
  left: number,
  top: number,
  width: number,
  names?: SequenceGeometry['names'],
  unnamed: string[] = [],
) {
  const shown = entries(view)
  const listed = view.groups.filter(({ id }) => names === 'staggered' || unnamed.includes(id))
  if (!shown.length && !listed.length) return { markup: '', height: 0 }
  const sequence = view.type === 'sequence'
  const margin = names ? 2 : 14
  const right = width - (sequence ? 4 : margin)
  let x = margin,
    y = sequence ? 14 : 16,
    markup = ''
  const row = sequence ? 28 : 32
  for (const group of listed) {
    const entry = boxEntry(view, group, plates, right - margin)
    const at = `translate(${left + x} ${top + y})`
    markup += `<g data-group="${escape(group.id)}" transform="${at}">${entry.markup}</g>`
    y += entry.height
  }
  for (const entry of shown) {
    const [label, room] = labels[entry]
    const size = 40 + room
    if (x > margin && x + size > right) {
      x = margin
      y += row
    }
    const sample = swatch(entry, plates, sequence || !!view.story)
    const words = text(label, 40, 15, plates.ordinary.heading)
    markup += `<g transform="translate(${left + x} ${top + y})">${sample}${words}</g>`
    x += size + 20
  }
  if (!shown.length) y -= row
  return { markup: `<g data-legend="">${markup}</g>`, height: y + (sequence ? 34 : 38) }
}
