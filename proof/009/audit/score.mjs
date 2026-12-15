/** Reuse the original spike scorer with the complete generated records. */
import { score } from '../../../experiments/001/src/score.mjs'
import { VARIANTS } from '../../../experiments/001/src/fixtures.mjs'
import { labelWidth } from '../../poc/measure.mjs'

function graph(view) {
  return {
    direction: view.direction,
    nodes: new Map(view.nodes.map((node) => [node.id, node])),
    groups: view.groups.map((group) => ({ ...group, members: group.nodes })),
    edges: view.edges.map((edge) => ({ ...edge, id: edge.from + '>' + edge.to })),
  }
}

/** Apply the exact 001 permutations to the integrated graph before measuring it. */
export function compare(view, name) {
  const variant = VARIANTS[name](graph(view))
  return {
    ...view,
    nodes: [...variant.nodes.values()].map((n) => ({
      owners: [],
      details: [],
      rows: [],
      status: false,
      inside: 0,
      ...n,
    })),
    groups: variant.groups.map((g) => ({ ...g, nodes: g.members })),
    edges: variant.edges.map((e) => ({ ...e, label: e.label ?? '' })),
  }
}

const box = ({ x, y, w, h }) => ({ x, y, width: w, height: h })
/** Compute the same crossing, heading, spacing and route metrics as 001. */
export function metrics(view, geometry) {
  const g = graph(view)
  const geo = {
    width: geometry.width,
    height: geometry.height,
    nodes: Object.fromEntries(geometry.boxes.map((b) => [b.id, box(b)])),
    groups: Object.fromEntries(
      geometry.groups.map((b) => [
        b.id,
        {
          ...box(b),
          heading: { x: b.headingX, y: b.headingY - 15, width: b.headingWidth ?? b.w - 24, height: 18 },
        },
      ]),
    ),
    edges: geometry.routes.map((r) => {
      const e = g.edges.find((edge) => edge.id === r.key)
      const width = labelWidth(e.label)
      const labelBox = r.label && { x: r.label.x - width / 2, y: r.label.y - 12, width, height: 15 }
      return { ...e, points: r.points, labelBox }
    }),
  }
  // The reference scorer knows only rectangles. Keep its raw verdict and also
  // measure attachment to the actual sloping outline in normalized box space.
  const attached = (point, id) => {
    const { x, y, width, height } = geo.nodes[id]
    const dx = Math.abs(point.x - x - width / 2) / (width / 2)
    const dy = Math.abs(point.y - y - height / 2) / (height / 2)
    const distance = g.nodes.get(id).shape === 'diamond' ? dx + dy : Math.max(dx, dy)
    return (Math.abs(distance - 1) * Math.min(width, height)) / 2 <= 1
  }
  const detached = geo.edges
    .filter((e) => !attached(e.points[0], e.from) || !attached(e.points.at(-1), e.to))
    .map((e) => e.id)
  for (const [id, n] of g.nodes) if (n.shape === 'cylinder') g.nodes.set(id, { ...n, shape: 'store' })
  const { summary, issues } = score(g, geo, { viewports: [] })
  return { summary, issues, detached }
}
