/** Assign fixed boundary ports and find clear label positions on ELK routes. */
import {SourceError} from './contract.mjs'
import {labelWidth} from './measure.mjs'

function center(box) {
  if (!box.rows.length) return box.h / 2
  const middle = box.rows[Math.floor(box.rows.length / 2)]
  return box.rows.length % 2 ? middle.y + middle.h / 2 : middle.y - 4
}

function portsAt(box, edges, down, input, {index, layer}) {
  const own = input ? 'to' : 'from'
  const peer = input ? 'from' : 'to'
  const side = down ? (input ? 'NORTH' : 'SOUTH') : (input ? 'WEST' : 'EAST')
  const links = edges.filter(e => e[own] === box.id)
  const order = down ? index : layer
  const distance = e => Math.abs(order.get(e[peer]) - order.get(box.id))
  links.sort((a,b) => distance(a) - distance(b) || index.get(a[peer]) - index.get(b[peer]))
  const rows = links.map(edge => box.rows.find(row => row.id === edge[peer]))
  const align = rows.every((row, i) => row && (!i || rows[i-1].y < row.y))
  const middle = links.length === 1 ? center(box) : box.h / 2
  return links.map((edge, i) => {
    const y = align ? rows[i].y + rows[i].h / 2 : middle + 16 * (i - (links.length - 1) / 2)
    const x = box.w / 2 + i * 16
    if (down && x > box.w - 12) {
      throw new SourceError('There are too many connections along one plate.', 'Widen the preview or remove a branch.')
    }
    return {
      id:(input ? 'in' : 'out') + edges.indexOf(edge), width:0, height:0,
      x:down ? x : (input ? 0 : box.w), y:down ? (input ? 0 : box.h) : y,
      layoutOptions:{'elk.port.side':side}
    }
  })
}

/**
 * Convert authored links into port-to-port edges with private engine identifiers.
 * @throws {SourceError} When the article is too narrow for independent connection points.
 */
export function connect(boxes, links, down, layer) {
  const index = new Map(boxes.map((box, i) => [box.id, i]))
  const children = boxes.map((box, i) => ({
    id:'n' + i, width:box.w, height:box.h,
    ports:[...portsAt(box, links, down, false, {index, layer}), ...portsAt(box, links, down, true, {index, layer})],
    layoutOptions:{'elk.portConstraints':'FIXED_POS'}
  }))
  const edges = links.map((_, i) => ({id:'e' + i, sources:['out' + i], targets:['in' + i]}))
  if (down) {
    // Invisible ordering constraints keep peers in separate layers on phones.
    for (let i = 1; i < boxes.length; i++) {
      if (links.some(e => e.from === boxes[i - 1].id && e.to === boxes[i].id)) continue
      edges.push({id:'order' + i, sources:[children[i - 1].id], targets:[children[i].id]})
    }
  }
  return {id:'diagram', children, edges}
}

function intersects(a, b, clearance) {
  return a.x < b.x + b.w + clearance && a.x + a.w + clearance > b.x &&
    a.y < b.y + b.h + clearance && a.y + a.h + clearance > b.y
}

function segmentsOf({points, key}) {
  return points.slice(1).map((p, i) => {
    const q = points[i]
    return {key, x:Math.min(p.x, q.x), y:Math.min(p.y, q.y), w:Math.abs(p.x - q.x), h:Math.abs(p.y - q.y)}
  })
}

function anchors(segment, width) {
  const {x, y, w, h} = segment
  if (w >= width + 24) {
    const end = width / 2 + 12
    const positions = [x + w / 2, x + w - end, x + end]
    return positions.flatMap(x => [{x, y:y - 10}, {x, y:y + 20}])
  }
  if (h >= 36) {
    const gap = width / 2 + 10
    return [{x:x - gap, y:y + h / 2 + 4}, {x:x + gap, y:y + h / 2 + 4}]
  }
  return []
}

function placeLabel(route, text, obstacles, width, height) {
  const w = labelWidth(text)
  const segments = segmentsOf(route).sort((a,b) => b.w - a.w || b.h - a.h)
  for (const segment of segments) {
    for (const label of anchors(segment, w)) {
      const area = {x:label.x - w / 2, y:label.y - 12, w, h:16}
      if (area.x < 5 || area.y < 5 || area.x + w > width - 5 || area.y + area.h > height - 5) continue
      if (obstacles.some(o => intersects(area, o, 5))) continue
      obstacles.push(area)
      return label
    }
  }
  throw new SourceError(`The label on ${route.key} has no clear space.`, 'Shorten the label or widen the preview.',1,1,{link:route.key})
}

function routeOf(edge, section, offset) {
  const {startPoint, endPoint, bendPoints = []} = section
  const points = [startPoint, ...bendPoints, endPoint].map(({x, y}) => ({x:x + offset, y}))
  return {key:edge.from + '>' + edge.to, points, label:null}
}

/**
 * Project authored paths in source order, leaving labels clear of occupied space.
 * @throws {SourceError} When a route cuts through a plate or a label cannot fit.
 */
export function trace(edges, paths, offset, boxes, width, height) {
  const routes = edges.map((edge, i) => routeOf(edge, paths[i].sections[0], offset))
  const segments = routes.flatMap(segmentsOf)
  for (const segment of segments) {
    if (boxes.some(box => intersects(segment, box, 0))) {
      throw new SourceError(`The link ${segment.key} crosses a plate.`, 'Widen the preview or remove a branch.',1,1,{link:segment.key})
    }
  }
  const obstacles = [...boxes, ...segments]
  for (const [i, edge] of edges.entries()) {
    if (edge.label) routes[i].label = placeLabel(routes[i], edge.label, obstacles, width, height)
  }
  return routes
}
