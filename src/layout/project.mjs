/** Project nested ELK coordinates into one SVG and reserve clear group labels. */
import { morePlaces, trace } from './routes.mjs'
import { headingArea, placeHeading } from './headings.js'
import { groupStyle, ownGroup, usesGroupTree } from './nesting.js'
import { piecesOf, spreadLinks, straightOut } from './own-group.js'
import { trim } from './trim.mjs'
import { LayoutError } from './error.js'

const section = ([startPoint, ...rest]) => ({
  sections: [{ startPoint, bendPoints: rest.slice(0, -1), endPoint: rest.at(-1) }],
})

/** Covers the pixels that the engine's fractions reach into, so what is inside keeps its distance. */
function wholePixels(group) {
  return { ...group, w: Math.ceil(group.w), h: Math.ceil(group.h) }
}

/** Moves an end to the outline of its group, past what rounding left between them. */
function snap(point, next, group) {
  const horizontal = point.y === next.y
  const [axis, size] = horizontal ? ['x', 'w'] : ['y', 'h']
  point[axis] = next[axis] < group[axis] + group[size] / 2 ? group[axis] : group[axis] + group[size]
}

/**
 * Read link sections relative to their engine containers and translate once.
 * @param places - Where to try the text along upright links, as shares of their length.
 * @param tree - The engine placed the groups as a tree.
 * @throws {LayoutError} When an edge or group cannot be represented safely.
 */
export function project(view, boxes, graph, slot, places, tree = usesGroupTree(view)) {
  const width = Math.max(slot, Math.ceil(graph.width))
  const height = Math.ceil(graph.height)
  const placed = new Map()
  const paths = new Map()
  function visit(parent, x, y) {
    for (const child of parent.children ?? []) {
      const rect = { x: Math.round(x + child.x), y: Math.round(y + child.y), w: child.width, h: child.height }
      placed.set(child.id, rect)
      visit(child, rect.x, rect.y)
    }
    for (const edge of parent.edges ?? []) paths.set(edge.id, edge)
  }
  const origin = { x: Math.floor((width - graph.width) / 2), y: 0 }
  visit(graph, origin.x, origin.y)
  const positions = boxes.map((b, i) => ({ ...b, ...placed.get('n' + i) }))
  const outlines = view.groups.map((g, i) => {
    const outline = { id: g.id, ...placed.get('g' + i) }
    return tree ? wholePixels(outline) : outline
  })
  const byId = new Map([...positions, ...outlines].map((area) => [area.id, area]))
  const links = view.edges.map((link, i) => {
    if (tree && ownGroup(view.groups, link) !== undefined) return
    const { from, to } = link
    const edge = paths.get('e' + i)
    if (edge?.sections?.length !== 1)
      throw new LayoutError('Missing route from ' + from + ' to ' + to + '.', 'Simplify the connections.')
    const { x, y } = placed.get(edge.container) ?? origin
    const translate = (point) => ({ x: Math.round(point.x + x), y: Math.round(point.y + y) })
    const { startPoint, bendPoints = [], endPoint } = edge.sections[0]
    const points = [startPoint, ...bendPoints, endPoint].map(translate)
    if (outlines.includes(byId.get(from))) snap(points[0], points[1], byId.get(from))
    if (outlines.includes(byId.get(to))) snap(points.at(-1), points.at(-2), byId.get(to))
    return points
  })
  const passing = links.filter(Boolean)
  const groups = outlines.map((outline, i) => placeHeading(view.groups[i], outline, passing, groupStyle(view, false)))
  const headings = groups.map(headingArea)
  const pieces = passing.flatMap(piecesOf)
  const spread = spreadLinks(view.groups, view.edges.filter((_, i) => !links[i]))
  for (const [i, link] of view.edges.entries()) {
    if (links[i]) continue
    const group = ownGroup(view.groups, link)
    const inner = byId.get(link.from === group ? link.to : link.from)
    const others = [...positions.filter((box) => box !== inner), ...headings]
    links[i] = straightOut(link, inner, byId.get(group), others, pieces, spread.has(link))
    pieces.push(...piecesOf(links[i]))
  }
  const plates = [...positions, ...headings]
  const routes = trace(view.edges, links.map(section), 0, plates, width, height, places ?? (tree ? morePlaces : undefined), tree ? groups : [])
  return trim({ width, height, boxes: positions, groups, routes }, view.edges)
}
