/** Anchor horizontal connections on distinct ports in authored rank order. */
import { fold } from '../outline.js'
import { sheetsOf } from './type.mjs'

function center(box) {
  if (!box.rows.length) return box.h / 2
  const middle = box.rows[Math.floor(box.rows.length / 2)]
  return box.rows.length % 2 ? middle.y + middle.h / 2 : middle.y - 4
}

const normalPitch = 16
const loopPitch = 24
const labelPitch = 32
/** Space around the text of a loop, up to the next link. */
const loopText = 14

/** How wide a circle or a cross is across its link, with a little space. */
const markWidth = 13
const marked = (end) => end === 'circle' || end === 'cross'

function endsAt(id, edges, input, across) {
  const ports = []
  for (const [i, { from, to, label, text, ends }] of edges.entries()) {
    if (from === to) {
      if (from === id && !input) ports.push({ id: 'out' + i, peer: id, text }, { id: 'in' + i, peer: id, text })
    } else if (across && (input ? to : from) === id) {
      ports.push({ id: (input ? 'in' : 'out') + i, peer: input ? from : to, label, text, marked: marked(input ? ends?.to : ends?.from) })
    }
  }
  const repeated = ports.some((p) => p.label && ports.some((q) => p !== q && p.peer === q.peer))
  const rise = Math.max(0, ...ports.map((p) => p.text?.rise ?? 0))
  // The text of a loop is centered on it, so half of it reaches past each of its two ends.
  const loop = Math.max(loopPitch, Math.ceil((loopText + rise / 2) / 1.5))
  const pitch = repeated ? labelPitch + rise : ports.some((p) => p.peer === id) ? loop : normalPitch
  return { ports, pitch }
}

/**
 * Reserve a half pitch at either end for fixed ports. ELK leaves a full pitch at each end. It can put plain
 * links closer than that, but circles and crosses would touch.
 */
function portHeight(id, edges, fixed, across) {
  function height(input) {
    const { ports, pitch } = endsAt(id, edges, input, across)
    if (!fixed && pitch === normalPitch && !ports.some((p) => p.marked)) return 0
    return pitch * (fixed ? ports.length : ports.length + 1)
  }
  return Math.max(height(true), height(false))
}

/**
 * The least size at which ELK, which spreads ports evenly over a side, keeps them `corner` px from its ends.
 *
 * @returns No size for a side without links.
 */
function spreadSize(id, edges, across, corner) {
  const sideways = [true, false].map((input) => endsAt(id, edges, input, across).ports.length)
  const others = edges.filter(({ from, to }) => from !== to && !across)
  const upright = [others.filter(({ to }) => to === id), others.filter(({ from }) => from === id)]
  const size = (count) => count && (count + 1) * (corner + 1)
  return { w: size(Math.max(...upright.map((links) => links.length))), h: size(Math.max(...sideways)) }
}

/** How far links stay from the ends of a side: past the corners a stack leaves empty, or the fold of a note. */
const cornerOf = (node) => (node.shape === 'note' ? fold + 2 : sheetsOf(node))

/** The height a part needs for its links, clear of its corners. */
export function portRoom(node, edges, fixed, across) {
  const room = portHeight(node.id, edges, fixed, across)
  const corner = cornerOf(node)
  if (!corner) return room
  // The room has half a pitch at either end already. A note is low, so it doesn't add the corner to that.
  if (fixed) return room + 2 * corner - (node.shape === 'note' ? normalPitch : 0)
  return Math.max(room, spreadSize(node.id, edges, across, corner).h)
}

/**
 * The width a part needs for links above or below it, to keep them off the corners of a stack or a note and
 * to keep circles and crosses apart. Other links go right up to a part's corners.
 */
export function spreadWidth(node, edges, across) {
  const crowded = edges.filter(({ from, to, ends }) => [from, to].includes(node.id) && (marked(ends?.from) || marked(ends?.to)))
  const space = Math.max(cornerOf(node), crowded.length > 1 ? markWidth : 0)
  return space && spreadSize(node.id, edges, across, space).w
}

function portsAt(box, edges, input, { index, layer }) {
  const side = input ? 'WEST' : 'EAST'
  const { ports, pitch } = endsAt(box.id, edges, input, true)
  const distance = (p) => Math.abs(layer.get(p.peer) - layer.get(box.id))
  ports.sort((a, b) => distance(a) - distance(b) || index.get(a.peer) - index.get(b.peer))
  const rows = ports.map(({ peer }) => box.rows.find((row) => row.id === peer))
  const align = rows.every((row, i) => row && (!i || rows[i - 1].y < row.y))
  const middle = ports.length === 1 ? center(box) : box.h / 2
  return ports.map(({ id }, i) => {
    const y = align ? rows[i].y + rows[i].h / 2 : middle + pitch * (i - (ports.length - 1) / 2)
    return {
      id,
      width: 0,
      height: 0,
      x: input ? 0 : box.w,
      y,
      layoutOptions: { 'elk.port.side': side },
    }
  })
}

/**
 * Convert authored links into port-to-port edges with private engine identifiers.
 */
export function connect(boxes, links, layer) {
  const index = new Map(boxes.map((box, i) => [box.id, i]))
  const children = boxes.map((box, i) => ({
    id: 'n' + i,
    width: box.w,
    height: box.h,
    ports: [...portsAt(box, links, false, { index, layer }), ...portsAt(box, links, true, { index, layer })],
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
  }))
  const edges = links.map((_, i) => ({ id: 'e' + i, sources: ['out' + i], targets: ['in' + i] }))
  return { id: 'diagram', children, edges }
}
