/** Project scanner records into the JSON vocabulary shared by layout and playback. */
import { emphasis } from '../../../experiments/003/scanner.mjs'
import { quoted, timeline } from './story.mjs'

function components(graph, story, locate) {
  const nodes = new Map(
    graph.nodes.map(({ id, label, shape, group, idRange }) => [
      id,
      {
        id,
        label,
        shape,
        group,
        range: locate(idRange),
        kind: 'service',
        subtitle: '',
        rows: [],
        outside: false,
        inside: 0,
        status: false,
        owners: [],
        details: [],
      },
    ]),
  )
  for (const {
    name,
    args: [id, ...args],
  } of graph.metadata) {
    if (name === 'kind') nodes.get(id).kind = args[0]
    if (name === 'subtitle') nodes.get(id).subtitle = quoted(args[0])
    if (name === 'rows') {
      nodes.get(id).rows = args
      for (const neighbor of args) nodes.get(neighbor).status = true
    }
  }
  for (const step of story?.steps ?? []) {
    for (const { writes } of step.timed) {
      for (const [id, field, value, detail] of writes) {
        const node = nodes.get(id)
        if (field === 'owner') {
          if (value && !node.owners.includes(value)) node.owners.push(value)
        } else {
          node.status = true
          if (detail && !node.details.includes(detail)) node.details.push(detail)
        }
      }
    }
  }
  return [...nodes.values()]
}

/** Preserve requested shape and authored weight separately from static emphasis. */
export function project(graph, block) {
  const { locate, range } = block
  const declaration = graph.metadata.find((action) => action.name === 'view')
  const summary = graph.metadata.find((action) => action.name === 'summary')
  const heavy = new Set(emphasis(graph).resting)
  const edges = graph.edges.map(({ from, to, label, style, weight, labelRange, range }) => ({
    from,
    to,
    label,
    style,
    weight,
    heavy: heavy.has(from + '>' + to),
    range: locate(labelRange ?? range),
  }))
  const groups = graph.groups.map(({ id, label, nodes, idRange }) => ({
    id,
    label,
    nodes,
    inside: 0,
    range: locate(idRange),
  }))
  const story = timeline(graph)
  return {
    path: declaration?.args[0] ?? 'diagram',
    title: quoted(declaration?.args[1]),
    summary: quoted(summary?.args[0]),
    range,
    pathRange: declaration && locate(declaration.argumentRanges[0]),
    direction: graph.direction,
    groups,
    edges,
    nodes: components(graph, story, locate),
    story,
  }
}
