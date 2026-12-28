/** Routes the tracks between commits and writes them. */
import { element } from '../drawing/elements.js'
import { rounded, type Point } from '../drawing/path.js'
import { arrowhead, track } from '../drawing/print.js'
import type { Caption, Step } from './places.js'

function channel(from: Step, to: Step, fork: boolean, nodes: Step[], captions: Caption[], turn: boolean) {
  const low = Math.min(from.y, to.y)
  const high = Math.max(from.y, to.y)
  const blocked: [number, number][] = []
  for (const node of nodes) {
    if (node.y > low && node.y < high) blocked.push([node.x - 20, node.x + 20])
  }
  for (const item of captions) {
    const { x, y, width, height } = item
    const rotated = turn && item.kind === 'label'
    const half = rotated ? (width + height) / Math.SQRT2 / 2 : height / 2
    if (y + half < low || y - half > high) continue
    const reach = (rotated ? half : width / 2) + 12
    blocked.push([x - reach, x + reach])
  }
  const clear = (x: number) => blocked.every(([a, b]) => x <= a || x >= b)
  // Count the channels after clearing the parent's label, or several forks can take the same detour.
  if (fork) {
    let first = from.x
    if (!clear(first)) {
      first += 24
      while (first < to.x && !clear(first)) first++
    }
    const next = nodes.find(node => node.lane === from.lane && node.x > from.x)
    const plate = captions.find(item => item.kind === 'name' && item.lane === to.lane)
    const last = Math.min(to.x, next?.x ?? to.x, plate?.x ?? to.x) - 20
    for (let x = first + to.shift; x <= last; x++) if (clear(x)) return x
  } else {
    if (clear(to.x)) return to.x
    const before = nodes.findLast(node => node.lane === to.lane && node.x < to.x)
    const least = Math.max(from.x, before?.x ?? from.x) + 20
    for (let x = to.x - 24; x >= least; x--) if (clear(x)) return x
  }
}

function route(from: Step, to: Step, fork: boolean, down: boolean, bend: number): Point[] {
  const start: Point = [from.x, from.y]
  const end: Point = [to.x, to.y]
  if (from.lane === to.lane) return [start, end]
  if (down) {
    if (!fork) return [start, [from.x, to.y], end]
    if (!to.shift) return [start, [to.x, from.y], end]
    const y = from.y + Math.sign(to.y - from.y) * to.shift
    return [start, [from.x, y], [to.x, y], end]
  }
  if (bend === from.x) return [start, [bend, to.y], end]
  if (bend === to.x) return [start, [bend, from.y], end]
  return [start, [bend, from.y], [bend, to.y], end]
}

function head(points: Point[]) {
  const [x, y] = points[points.length - 1]
  const [a, b] = points[points.length - 2]
  return arrowhead(x - 10 * Math.sign(x - a), y - 10 * Math.sign(y - b),
    x === a ? y > b ? 'down' : 'up' : x > a ? 'right' : 'left')
}

/** Prints the dotted connection from the original change to its copy. */
export function dotted(d: string) {
  return element('path', {
    d, fill: 'none', stroke: 'stroke', 'stroke-width': 1.5, 'stroke-dasharray': '2 4', print: 'link',
  })
}

function connections(nodes: Step[], captions: Caption[], turn: boolean, down: boolean) {
  const paths: { lane: number; points: Point[]; copy: boolean; merge: boolean }[] = []
  for (const to of nodes) {
    for (const [index, parent] of to.parents.entries()) {
      const from = nodes[parent]
      const copy = !!to.commit.copies && index === to.parents.length - 1
      const merge = !!to.commit.merges && index > 0
      const fork = !merge && !copy
      if (copy && !down && from.lane !== to.lane) {
        // Run beside the source track so a later change can't hide the dots.
        const y = from.y + (from.lane ? -24 : 24)
        const bend = channel(from, to, false, nodes, captions, turn)
        if (bend === undefined) return
        const points: Point[] = [[from.x, from.y], [from.x, y], [bend, y], [bend, to.y]]
        if (bend !== to.x) points.push([to.x, to.y])
        paths.push({ lane: from.lane, points, copy, merge })
        continue
      }
      if (copy && down && from.lane !== to.lane) {
        // Less than half the way to the next lane, so a copy from there never shares these dots.
        const x = from.x + 14 * Math.sign(to.x - from.x)
        const points: Point[] = [[from.x, from.y], [x, from.y], [x, to.y], [to.x, to.y]]
        paths.push({ lane: from.lane, points, copy, merge })
        continue
      }
      const bend = down || from.lane === to.lane ? 0 : channel(from, to, fork, nodes, captions, turn)
      if (bend === undefined) return
      paths.push({ lane: fork ? to.lane : from.lane, points: route(from, to, fork, down, bend), copy, merge })
    }
  }
  return paths.sort((a, b) => a.lane - b.lane)
}

interface Segment {
  vertical: boolean
  axis: number
  low: number
  high: number
}

function segments(points: Point[]) {
  return points.slice(1).map(([x, y], i) => {
    const [a, b] = points[i]
    const vertical = a === x
    const start = vertical ? b : a
    const end = vertical ? y : x
    // A turn is rounded for up to twelve pixels. Keep the gap off turns and commit dots.
    const before = i ? 12 : 20
    const after = i === points.length - 2 ? 20 : 12
    const low = Math.min(start, end) + (start < end ? before : after)
    const high = Math.max(start, end) - (start < end ? after : before)
    return { vertical, axis: vertical ? x : y, low, high }
  })
}

function crossings(behind: Segment[], front: Segment[]) {
  const gaps = []
  for (const a of behind) {
    for (const b of front) {
      if (a.vertical === b.vertical || a.axis < b.low || a.axis > b.high ||
          b.axis < a.low || b.axis > a.high) continue
      // The ink and its offset band run from -1 to +6. Leave six pixels beyond each edge.
      gaps.push(a.vertical
        ? { x: a.axis - 1, y: b.axis - 7, width: 7, height: 19 }
        : { x: b.axis - 7, y: a.axis - 1, width: 19, height: 7 })
    }
  }
  return gaps
}

// Where two branches share a stretch of ink, the second band can cover the curve leaving it.
function sharedBends(points: Point[], front: Segment[]) {
  const bends: Point[][] = []
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]
    const shared = front.some(({ vertical, axis, low, high }) =>
      vertical ? x === axis && y >= low && y <= high : y === axis && x >= low && x <= high)
    if (!shared) continue
    const toward = ([a, b]: Point): Point =>
      [x + Math.sign(a - x) * Math.min(24, Math.abs(a - x)), y + Math.sign(b - y) * Math.min(24, Math.abs(b - y))]
    bends.push([toward(points[i - 1]), points[i], toward(points[i + 1])])
  }
  return bends
}

/** Prints each branch over earlier ones, declining an across layout when no gap is clear. */
export function tracks(
  nodes: Step[], captions: Caption[], turn: boolean, down: boolean, fill: (n: number) => string,
) {
  const paths = connections(nodes, captions, turn, down)
  if (!paths) return
  let body = ''
  if (!down) {
    for (const item of captions) {
      if (item.kind !== 'name') continue
      const first = nodes.find(node => node.lane === item.lane)
      if (first && !first.parents.length)
        body += track(rounded([[item.x, item.y], [first.x, first.y]], 12), fill(item.lane))
    }
  }
  let arrows = ''
  const behind: Segment[] = []
  const earlier: Point[][] = []
  for (const { lane, points, copy, merge } of paths) {
    const d = rounded(points, 12)
    if (copy) {
      body += dotted(d)
      continue
    }
    const front = segments(points)
    for (const gap of crossings(behind, front)) body += element('rect', { ...gap, fill: 'paper' })
    body += track(d, fill(lane))
    for (const previous of earlier) {
      for (const bend of sharedBends(previous, front))
        body += element('path', {
          d: rounded(bend, 12), fill: 'none', stroke: 'stroke', 'stroke-width': 2, print: 'link',
        })
    }
    behind.push(...front)
    earlier.push(points)
    if (merge) arrows += head(points)
  }
  return body + arrows
}
