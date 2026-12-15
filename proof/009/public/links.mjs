/** Draw route geometry and map normalized transfer positions onto the actual SVG paths. */

import { signal } from './motion.mjs'

function inset(corner, toward) {
  const dx = toward.x - corner.x
  const dy = toward.y - corner.y
  const length = Math.hypot(dx, dy)
  const fraction = Math.min(0.5, 10 / length)
  return `${corner.x + dx * fraction} ${corner.y + dy * fraction}`
}

function wire(points) {
  let path = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const corner = points[i]
    path += `L${inset(corner, points[i - 1])}Q${corner.x} ${corner.y} ${inset(corner, points[i + 1])}`
  }
  return path + `L${points.at(-1).x} ${points.at(-1).y}`
}

function terminals(append, group, points) {
  const dot = append(group, 'circle', { r: 2.75 })
  const head = append(group, 'path', { class: 'terminal' })
  return (reverse, tone) => {
    const source = reverse ? points.at(-1) : points[0]
    const target = reverse ? points[0] : points.at(-1)
    const previous = reverse ? points[1] : points.at(-2)
    const angle = (Math.atan2(target.y - previous.y, target.x - previous.x) * 180) / Math.PI
    dot.setAttribute('cx', source.x)
    dot.setAttribute('cy', source.y)
    head.setAttribute('transform', `translate(${target.x} ${target.y}) rotate(${angle})`)
    let shape = 'M0 0L-8 -4.5V4.5Z'
    if (tone === 'attention') shape += ' M-11 0V10H-16L-14 8L-16 6H-9.5V0Z'
    if (tone === 'blocked') shape = 'M-2 -6H-4V6H-2Z M-5 0L-13 -4.5V4.5Z'
    head.setAttribute('d', shape)
  }
}

function obstacles(figure, geometry) {
  const areas = geometry.boxes.map(({ x, y, w, h }) => ({ x, y, width: w, height: h }))
  for (const route of geometry.routes) {
    route.points.slice(1).forEach((point, index) => {
      const start = route.points[index]
      areas.push({
        x: Math.min(point.x, start.x),
        y: Math.min(point.y, start.y),
        width: Math.abs(start.x - point.x),
        height: Math.abs(start.y - point.y),
        route,
      })
    })
  }
  for (const text of figure.querySelectorAll('.protocol')) areas.push(text.getBBox())
  return areas
}

// A short message may fit above a straight run. The complete list lives in the controls.
function message(append, group, route, label, areas) {
  const [start, end] = route.points
  if (!label || route.label || route.points.length !== 2 || start.y !== end.y || start.y < 27) return
  const text = append(group, 'text', { x: (start.x + end.x) / 2, y: start.y - 11 }, label)
  const bounds = text.getBBox()
  const crowded = areas.some(
    (area) =>
      area.route !== route &&
      bounds.x < area.x + area.width + 8 &&
      bounds.x + bounds.width > area.x - 8 &&
      bounds.y < area.y + area.height + 8 &&
      bounds.y + bounds.height > area.y - 8,
  )
  if (crowded || bounds.width + 40 > Math.abs(start.x - end.x)) {
    text.remove()
    return
  }
  return text
}

function link(figure, append, route, edge, areas) {
  const group = append(figure, 'g', { 'data-route': route.key })
  const d = wire(route.points)
  append(group, 'path', { class: 'clearance', d })
  const path = append(group, 'path', { class: 'wire', d })
  const orient = terminals(append, group, route.points)
  const travel = signal(append, group, path, route)
  const protocol = route.label && append(group, 'text', { class: 'protocol', ...route.label }, edge.label)
  const labelWidth = protocol?.getComputedTextLength()
  group.classList.toggle('heavy', edge.heavy)
  group.classList.toggle('dotted', edge.style === 'dotted')
  orient(false, '')
  let previous, note
  return (transfer, response, held) => {
    if (group.classList.contains('held') !== held) group.classList.toggle('held', held)
    const flying = transfer?.routeOffset !== undefined
    if (
      previous?.reverse !== transfer?.reverse ||
      previous?.tone !== transfer?.tone ||
      previous?.label !== transfer?.label ||
      (previous?.routeOffset !== undefined) !== flying
    ) {
      group.classList.toggle('active', !!transfer)
      group.classList.toggle('flying', flying)
      group.classList.toggle('attention', transfer?.tone === 'attention')
      group.classList.toggle('blocked', transfer?.tone === 'blocked')
      orient(transfer?.reverse, flying ? '' : transfer?.tone)
      // Use the existing label slot when the direction-specific message fits.
      if (protocol) {
        protocol.textContent = transfer?.label || (transfer?.reverse ? '' : edge.label)
        if (protocol.getComputedTextLength() > labelWidth) protocol.textContent = ''
        protocol.classList.toggle('protocol', protocol.textContent === edge.label)
      }
      note?.remove()
      note = message(append, group, route, transfer?.label, areas)
      previous = transfer
    }
    travel(transfer, response)
  }
}

/** Project the latest delivery or current flight on each physical link. */
export function links(figure, append, view) {
  const edges = new Map(view.edges.map((edge) => [edge.from + '>' + edge.to, edge]))
  const areas = []
  const painters = view.geometry.routes.map((route) => ({
    key: route.key,
    paint: link(figure, append, route, edges.get(route.key), areas),
  }))
  if (view.story) areas.push(...obstacles(figure, view.geometry))
  return ({ outcomes, flights, facts }, response) => {
    const latest = new Map([...outcomes, ...flights].map((transfer) => [transfer.key, transfer]))
    for (const { key, paint } of painters) {
      const { from, to } = edges.get(key)
      const held = facts[to]?.owner === from || (facts[from]?.owner === to && !edges.has(to + '>' + from))
      paint(latest.get(key), response, held)
    }
  }
}
