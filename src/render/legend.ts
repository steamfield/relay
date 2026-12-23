import type { Diagram } from '../contract.js'
import { messageHead } from './ends.js'
import { text } from './ink.js'
import { job, offset } from './parts.js'
import { fill, stroke, type Color, type Plates } from './plates.js'
import { deferred } from './routes.js'

// Fixed words need no measuring. Each width leaves room for a wide system font at 13 px.
const labels = {
  message: ['message', 56],
  reply: ['reply', 34],
  open: ['without waiting', 96],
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
    case 'main':
      return arrow(p.ink, 'stroke-width="2"')
    case 'deferred':
      return arrow(p.laterLine, 'stroke-width="1.5" stroke-dasharray="4 5" stroke-linecap="round"')
  }
}

/** Draw the key below the map in the map's own shapes, wrapping to its width. */
export function legend(view: Diagram, plates: Plates, left: number, top: number, width: number, phone = false) {
  const shown = entries(view)
  if (!shown.length) return { markup: '', height: 0 }
  const sequence = view.type === 'sequence'
  const margin = phone ? 2 : 14
  const right = width - (sequence ? 4 : margin)
  let x = margin,
    y = sequence ? 14 : 16,
    markup = ''
  for (const entry of shown) {
    const [label, room] = labels[entry]
    const size = 40 + room
    if (x > margin && x + size > right) {
      x = margin
      y += sequence ? 28 : 32
    }
    const sample = swatch(entry, plates, sequence || !!view.story)
    const words = text(label, 40, 15, plates.ordinary.heading)
    markup += `<g transform="translate(${left + x} ${top + y})">${sample}${words}</g>`
    x += size + 20
  }
  return { markup: `<g data-legend="">${markup}</g>`, height: y + (sequence ? 34 : 38) }
}
