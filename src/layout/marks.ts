/** The size of each mark, and where links meet marks and states once they are routed. */
import type { Edge, Geometry, Mark, Part, Point, Rect, View } from '../contract.js'
import { inset } from '../outline.js'
import type { Tip } from './tree.js'

/** From one link to the next on a bar. */
export const barPitch = 22
/** How far a bar reaches past its outermost links. */
export const barReach = 20
const barThickness = 6

const isBar = (mark?: Mark) => mark === 'fork' || mark === 'join'

/** A mark's size where the drawing goes across or down. A bar stands across the flow. */
export function markSize(mark: Mark, links: number, across: boolean): { w: number; h: number } {
  if (mark === 'start') return { w: 14, h: 14 }
  if (mark === 'end') return { w: 18, h: 18 }
  if (mark === 'choice') return { w: 30, h: 30 }
  const length = 2 * barReach + barPitch * Math.max(0, links - 1)
  return across ? { w: barThickness, h: length } : { w: length, h: barThickness }
}

/** The most links that go to one side of a part, by which a bar gets its first length. */
export function mostAtOneSide({ edges }: Pick<View, 'edges'>, id: string): number {
  return Math.max(edges.filter(({ to }) => to === id).length, edges.filter(({ from }) => from === id).length)
}

/** Where links meet the marks of a view. */
export interface Tips {
  tipOf(edge: Edge, end: 'from' | 'to'): Tip | undefined
  /** A dot with more links than tips. Its links run together where they meet it. */
  isShared(id: string): boolean
}

/** A dot and a diamond have this many tips. */
const tipCount = 4
const outward: Tip[] = ['ahead', 'right', 'left', 'behind']
const inward: Tip[] = ['behind', 'right', 'left', 'ahead']

/** Gives each link of a dot or a choice a tip of its own, the way ahead to the first one that goes on. */
export function tipsOf({ nodes, edges }: Pick<View, 'nodes' | 'edges'>): Tips {
  const place = new Map(nodes.map(({ id }, i) => [id, i]))
  const goesBack = ({ from, to }: Edge) => (place.get(to) ?? Infinity) < (place.get(from) ?? -1)
  const tips = new Map<string, Tip>()
  const shared = new Set<string>()
  for (const { id, mark } of nodes) {
    if (!mark || isBar(mark)) continue
    const leaving = edges.filter(({ from }) => from === id).sort((a, b) => Number(goesBack(a)) - Number(goesBack(b)))
    const arriving = edges.filter(({ to }) => to === id).sort((a, b) => Number(goesBack(a)) - Number(goesBack(b)))
    if (leaving.length + arriving.length > tipCount) {
      if (mark !== 'choice') shared.add(id)
      continue
    }
    const free = new Set<Tip>(outward)
    function take(wanted: Tip[]) {
      const tip = wanted.find((tip) => free.has(tip))!
      free.delete(tip)
      return tip
    }
    // The first way in and the first way out keep the line of the drawing. The others share what is left.
    if (arriving.length) tips.set('to ' + arriving[0].id, take(inward))
    for (const edge of leaving) tips.set('from ' + edge.id, take(outward))
    for (const edge of arriving.slice(1)) tips.set('to ' + edge.id, take(inward))
  }
  return { tipOf: ({ id }, end) => tips.get(end + ' ' + id), isShared: (id) => shared.has(id) }
}

/**
 * Cuts a bar to its links: from the first to the last, and as far past each as a bar reaches. A link that
 * meets one end of the bar, as one from the group around it can, follows that end.
 */
function fitBar(bar: Rect, meets: Point[], across: boolean): void {
  const axis = across ? 'y' : 'x'
  const atSide = (point: Point) =>
    across ? point.x <= bar.x || point.x >= bar.x + bar.w : point.y <= bar.y || point.y >= bar.y + bar.h
  const [beside, atEnds] = [meets.filter(atSide), meets.filter((point) => !atSide(point))]
  if (!beside.length) return
  const middle = across ? bar.y + bar.h / 2 : bar.x + bar.w / 2
  const along = beside.map((point) => point[axis])
  const first = Math.min(...along) - barReach
  const length = Math.max(...along) + barReach - first
  if (across) [bar.y, bar.h] = [first, length]
  else [bar.x, bar.w] = [first, length]
  for (const point of atEnds) point[axis] = point[axis] < middle ? first : first + length
}

/** Drops the points where a link doesn't turn. */
export function corners(points: Point[]): Point[] {
  const kept: Point[] = []
  for (const point of points) {
    const [before, last] = [kept.at(-2), kept.at(-1)]
    if (last && last.x === point.x && last.y === point.y) continue
    if (before && last && ((before.x === last.x && last.x === point.x) || (before.y === last.y && last.y === point.y)))
      kept.pop()
    kept.push(point)
  }
  return kept
}

/** Makes every stretch upright or level again, where rounding moved one of its ends by a pixel. */
function squareUp(points: Point[]) {
  for (const [i, point] of points.slice(1).entries()) {
    const before = points[i]
    if (Math.abs(point.x - before.x) < Math.abs(point.y - before.y)) point.x = before.x
    else point.y = before.y
  }
}

/** Puts the start of a link at the middle of its side again, where rounding moved it by a pixel. */
function center(points: Point[], { x, y, w, h }: Rect) {
  const [end] = points
  if (Math.abs(end.x - x - w / 2) <= 1) end.x = x + w / 2
  if (Math.abs(end.y - y - h / 2) <= 1) end.y = y + h / 2
}

const isFlat = ([end, next]: Point[]) => end.y === next.y

/** A step this small just before a state reads as a mistake. */
const kink = 8
/** Between two links on one side of a state, and from a link to the end of that side. */
const portGap = 12

/** Moves the start of a link along the side of its state, when that takes a small step out of it. */
function straighten(points: Point[], area: Rect, others: Point[], gap: number) {
  const [end, , step, next] = points
  if (!next) return
  const [along, side, across] = isFlat(points) ? (['y', 'h', 'x'] as const) : (['x', 'w', 'y'] as const)
  const inside = step[along] - area[along]
  if (Math.abs(step[along] - end[along]) > kink || Math.min(inside, area[side] - inside) < portGap) return
  if (others.some((other) => {
    const [before, after] = [end, step].map((point) => Math.abs(other[along] - point[along]))
    return other[across] === end[across] && (after < portGap || (after < gap && after < before))
  })) return
  points.splice(0, 3, { ...end, [along]: step[along] })
}

/** Brings the start of a link from the room around a part to the outline that is drawn. */
function meet(points: Point[], area: Rect, shape: Part['shape']) {
  const [end] = points
  const flat = isFlat(points)
  const [axis, size] = flat ? (['x', 'w'] as const) : (['y', 'h'] as const)
  end[axis] = Math.min(Math.max(end[axis], area[axis]), area[axis] + area[size])
  const far = end[axis] > area[axis]
  end[axis] += (far ? -1 : 1) * inset(shape, area, flat, far, flat ? end.y - area.y : end.x - area.x)
}

/** How far each point of a link is from its start. */
export function distancesAlong(points: Point[]): number[] {
  let distance = 0
  return points.map(({ x, y }, i) => (distance += i ? Math.hypot(x - points[i - 1].x, y - points[i - 1].y) : 0))
}

/**
 * Ends every link on the outline it goes to, and cuts every bar to its links.
 *
 * @param across - Tells whether links meet a part at its left and right.
 * @param smooth - Take small steps out of the links.
 * @param gapAt - Between two links on one side of a part, when words beside them need more than usual.
 */
export function meetOutlines(
  { nodes, edges }: Pick<View, 'nodes' | 'edges'>,
  { boxes, groups, routes }: Pick<Geometry, 'boxes' | 'groups' | 'routes'>,
  across: (id: string) => boolean,
  smooth: boolean,
  gapAt: (id: string) => number = () => portGap,
): void {
  const areas = new Map<string, Rect>([...groups, ...boxes].map((area) => [area.id, area]))
  const parts = new Map(nodes.map((node) => [node.id, node]))
  const ends = edges.flatMap(({ from, to }, i) => [
    { id: from, route: routes[i], isStart: true },
    { id: to, route: routes[i], isStart: false },
  ])
  const pointOf = ({ route, isStart }: (typeof ends)[number]) => route.points.at(isStart ? 0 : -1)!
  /** Works on a link from one of its ends. */
  function from({ route, isStart }: (typeof ends)[number], change: (points: Point[]) => void) {
    const points = isStart ? route.points : route.points.toReversed()
    change(points)
    route.points = isStart ? points : points.toReversed()
  }
  for (const route of routes) route.points = corners(route.points)
  // A tip of a mark is a fixed place, so what rounding left goes to the other end.
  const marked = ({ id }: { id: string }) => Number(!!parts.get(id)?.mark)
  for (const end of ends.toSorted((a, b) => marked(a) - marked(b))) {
    if (marked(end)) from(end, (points) => center(points, areas.get(end.id)!))
    from(end, squareUp)
  }
  for (const end of ends) {
    const part = parts.get(end.id)
    if (!smooth || !part || part.mark) continue
    const others = ends.filter(({ route }) => route !== end.route).map(pointOf)
    from(end, (points) => straighten(points, areas.get(end.id)!, others, gapAt(end.id)))
  }
  for (const { id, mark } of nodes)
    if (isBar(mark)) fitBar(areas.get(id)!, ends.filter((end) => end.id === id).map(pointOf), across(id))
  for (const end of ends) from(end, (points) => meet(points, areas.get(end.id)!, parts.get(end.id)?.shape ?? 'square'))
  for (const route of routes) route.distances = distancesAlong(route.points)
}
