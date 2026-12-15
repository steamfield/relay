/** Study geometry for the fixed rr, Foreman and billing comparisons only. */
const left = (box, d = 0) => [box.x, box.cy + d]
const right = (box, d = 0) => [box.end, box.cy + d]
const top = (box, d = 0) => [box.cx + d, box.y]
const bottom = (box, d = 0) => [box.cx + d, box.base]
const between = (a, b, x) => [a, [x, a[1]], [x, b[1]], b]
const down = (a, b, y) => [a, [a[0], y], [b[0], y], b]

function path(name, { from, to }, boxes, width) {
  const a = boxes[from],
    b = boxes[to]
  if (name === 'rr') {
    const starts = { one: { mini: -24, linux: 0, spare: 24 }, three: { mini: -16, linux: 16 } }
    const ends = {
      mini: { one: -20, two: 0, three: 20 },
      linux: { one: -14, three: 14 },
      spare: { one: -14, four: 14 },
    }
    const s = right(a, starts[from]?.[to] ?? 0),
      t = left(b, ends[to][from])
    const dx = (t[0] - s[0]) * 0.44
    return 'M' + s + ' C' + [s[0] + dx, s[1]] + ' ' + [t[0] - dx, t[1]] + ' ' + t
  }
  const points = name === 'foreman' ? foreman(a, b, from, to, width) : billing(a, b, from, to, width, boxes)
  return 'M' + points.join(' L')
}

function foreman(a, b, from, to, width) {
  const rank = ['consoleJob', 'commands', 'checks'].indexOf(to)
  if (width < 600) {
    if (from === 'lead') return [bottom(a), top(b)]
    return between(left(a, -rank * 22 + 22), left(b), 26 - rank * 10)
  }
  if (from === 'lead') return [right(a), left(b)]
  return between(right(a, (rank - 1) * 48), left(b), (a.end + b.x) / 2)
}

function billing(a, b, from, to, width, boxes) {
  if (to === 'ready' && from === 'lookup') return between(right(a), right(b), width - 9)
  if (from === 'jobs') {
    const s = bottom(a, to === 'writer' ? -36 : 36)
    return down(s, top(b), (s[1] + b.y) / 2)
  }
  if (to === 'receipt') {
    const channel = from === 'archive' ? -32 : 32
    return down(bottom(a), top(b, channel), (boxes.archive.base + b.y) / 2)
  }
  return [bottom(a), top(b)]
}

function svg(parent, tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
  parent.append(el)
  return el
}

function route(parent, edge, d, boxes) {
  const key = edge.from + '>' + edge.to
  const group = svg(parent, 'g', { 'data-link': key })
  const line = svg(group, 'path', { d, 'stroke-dasharray': edge.style === 'dotted' ? '4 4' : 'none' })
  const length = line.getTotalLength()
  if (edge.label) {
    const b = boxes[edge.from]
    const yes = edge.label === 'Yes'
    svg(group, 'text', { x: yes ? b.end + 5 : b.cx + 7, y: yes ? b.cy - 7 : b.base + 18 }).textContent = edge.label
  }
  const tip = svg(group, 'polygon', { points: '0,0 -8,4 -8,-4' })
  const dot = svg(group, 'circle', { r: 5, visibility: 'hidden' })
  let last
  return (frame, active) => {
    const t = active.get(key)
    const held = frame.facts[edge.to].owner === edge.from
    const tone = t?.tone === 'blocked' ? 'blocked' : held ? 'held' : t ? 'active' : 'idle'
    const orientation = String(t?.reverse) + tone
    if (last !== orientation) {
      const end = t?.reverse ? 0 : length
      const p = line.getPointAtLength(end),
        q = line.getPointAtLength(end + (end ? -3 : 3))
      tip.setAttribute(
        'transform',
        'translate(' + p.x + ' ' + p.y + ') rotate(' + (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI + ')',
      )
      group.dataset.tone = tone
      last = orientation
    }
    const flying = t?.routeOffset !== undefined
    dot.setAttribute('visibility', flying ? 'visible' : 'hidden')
    if (flying) {
      const p = line.getPointAtLength(length * t.routeOffset)
      dot.setAttribute('cx', p.x)
      dot.setAttribute('cy', p.y)
    }
  }
}

/** Connect the measured plate boundaries after grid layout. */
export function wire(map, story, nodes) {
  map.querySelector('svg')?.remove()
  const bounds = map.getBoundingClientRect()
  const boxes = Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => {
      const box = node.getBoundingClientRect(),
        x = box.x - bounds.x,
        y = box.y - bounds.y
      return [
        id,
        { x, y, end: x + box.width, base: y + box.height, cx: x + box.width / 2, cy: y + box.height / 2 },
      ]
    }),
  )
  const surface = svg(map, 'svg', { 'aria-hidden': true, width: bounds.width, height: bounds.height })
  const paints = story.edges.map((e) => route(surface, e, path(story.name, e, boxes, bounds.width), boxes))
  return (frame) => {
    const active = new Map([...frame.outcomes, ...frame.flights].map((t) => [t.route, t]))
    for (const paint of paints) paint(frame, active)
  }
}
