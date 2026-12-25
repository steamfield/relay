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
  const preferred = fork ? from.x : to.x
  if (clear(preferred)) return preferred
  for (let offset = 24; offset <= to.x - from.x - 20; offset++) {
    const x = preferred + (fork ? offset : -offset)
    if (clear(x)) return x
  }
}

function route(from: Step, to: Step, fork: boolean, down: boolean, bend: number): Point[] {
  const start: Point = [from.x, from.y]
  const end: Point = [to.x, to.y]
  if (from.lane === to.lane) return [start, end]
  if (down) return [start, fork ? [to.x, from.y] : [from.x, to.y], end]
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
  return element('path', { d, fill: 'none', stroke: 'stroke', 'stroke-width': 1.5, 'stroke-dasharray': '2 4' })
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
        const x = from.x + 18 * Math.sign(to.x - from.x)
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
  for (const { lane, points, copy, merge } of paths) {
    const d = rounded(points, 12)
    if (!copy && points.length > 2)
      body += element('path', { d, fill: 'none', stroke: 'paper', 'stroke-width': 18 })
    body += copy ? dotted(d) : track(d, fill(lane))
    if (merge) arrows += head(points)
  }
  return body + arrows
}
