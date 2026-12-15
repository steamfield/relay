/** Anchor horizontal connections on distinct ports in authored rank order. */

function center(box) {
  if (!box.rows.length) return box.h / 2
  const middle = box.rows[Math.floor(box.rows.length / 2)]
  return box.rows.length % 2 ? middle.y + middle.h / 2 : middle.y - 4
}

function portsAt(box, edges, input, { index, layer }) {
  const own = input ? 'to' : 'from'
  const peer = input ? 'from' : 'to'
  const side = input ? 'WEST' : 'EAST'
  const links = edges.filter((e) => e[own] === box.id)
  const order = layer
  const distance = (e) => Math.abs(order.get(e[peer]) - order.get(box.id))
  links.sort((a, b) => distance(a) - distance(b) || index.get(a[peer]) - index.get(b[peer]))
  const rows = links.map((edge) => box.rows.find((row) => row.id === edge[peer]))
  const align = rows.every((row, i) => row && (!i || rows[i - 1].y < row.y))
  const middle = links.length === 1 ? center(box) : box.h / 2
  return links.map((edge, i) => {
    const y = align ? rows[i].y + rows[i].h / 2 : middle + 16 * (i - (links.length - 1) / 2)
    return {
      id: (input ? 'in' : 'out') + edges.indexOf(edge),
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
