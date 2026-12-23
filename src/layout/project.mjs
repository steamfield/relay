import { heading } from '../contract.js'
/** Project nested ELK coordinates into one SVG and reserve clear group labels. */
import { trace } from './routes.mjs'
import { textWidth } from './measure.mjs'
import { trim } from './trim.mjs'
import { LayoutError } from './error.js'

function headingBounds(group, rect, paths) {
  const width = textWidth(heading(group))
  const blocked = []
  for (const { sections } of paths) {
    const { startPoint, endPoint, bendPoints = [] } = sections[0]
    const points = [startPoint, ...bendPoints, endPoint]
    for (const [i, b] of points.slice(1).entries()) {
      const a = points[i]
      if (Math.max(a.y, b.y) < rect.y - 2 || Math.min(a.y, b.y) > rect.y + 28) continue
      blocked.push({ left: Math.min(a.x, b.x) - 10, right: Math.max(a.x, b.x) + 10 })
    }
  }
  let x = rect.x + 12
  for (const { left, right } of blocked.sort((a, b) => a.left - b.left)) {
    if (x + width > left && x < right) x = right
  }
  if (x + width > rect.x + rect.w - 10) {
    throw new LayoutError(
      'A link would cross the ' + group.label + ' heading.',
      'Widen the diagram or shorten the group name.',
    )
  }
  rect.headingX = x
  rect.headingWidth = width
  rect.headingY = rect.y + 19
  return { x, y: rect.y + 4, w: width, h: 19 }
}

/**
 * Read link sections relative to their engine containers and translate once.
 * @throws {LayoutError} When an edge or group cannot be represented safely.
 */
export function project(view, boxes, graph, slot) {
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
  const groups = view.groups.map((g, i) => ({ id: g.id, ...placed.get('g' + i) }))
  const links = view.edges.map(({ from, to }, i) => {
    const edge = paths.get('e' + i)
    if (edge?.sections?.length !== 1)
      throw new LayoutError('Missing route from ' + from + ' to ' + to + '.', 'Simplify the connections.')
    const { x, y } = placed.get(edge.container) ?? origin
    const translate = (point) => ({ x: Math.round(point.x + x), y: Math.round(point.y + y) })
    const { startPoint, bendPoints = [], endPoint } = edge.sections[0]
    return {
      sections: [
        {
          startPoint: translate(startPoint),
          bendPoints: bendPoints.map(translate),
          endPoint: translate(endPoint),
        },
      ],
    }
  })
  const headings = groups.map((g, i) => headingBounds(view.groups[i], g, links))
  const routes = trace(view.edges, links, 0, [...positions, ...headings], width, height)
  return trim({ width, height, boxes: positions, groups, routes }, view.edges)
}
