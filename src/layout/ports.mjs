/** Anchor horizontal connections on distinct ports in authored rank order. */

function center(box) {
  if (!box.rows.length) return box.h / 2
  const middle = box.rows[Math.floor(box.rows.length / 2)]
  return box.rows.length % 2 ? middle.y + middle.h / 2 : middle.y - 4
}

const normalPitch = 16
const loopPitch = 24
const labelPitch = 32

function endsAt(id, edges, input, across) {
  const ports = []
  for (const [i, { from, to, label }] of edges.entries()) {
    if (from === to) {
      if (from === id && !input) ports.push({ id: 'out' + i, peer: id }, { id: 'in' + i, peer: id })
    } else if (across && (input ? to : from) === id) {
      ports.push({ id: (input ? 'in' : 'out') + i, peer: input ? from : to, label })
    }
  }
  const repeated = ports.some((p) => p.label && ports.some((q) => p !== q && p.peer === q.peer))
  const pitch = repeated ? labelPitch : ports.some((p) => p.peer === id) ? loopPitch : normalPitch
  return { ports, pitch }
}

/** Reserve a half pitch at either end for fixed ports. ELK leaves a full pitch at each end. */
export function portHeight(id, edges, fixed, across) {
  function height(input) {
    const { ports, pitch } = endsAt(id, edges, input, across)
    if (!fixed && pitch === normalPitch) return 0
    return pitch * (fixed ? ports.length : ports.length + 1)
  }
  return Math.max(height(true), height(false))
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
