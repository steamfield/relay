/** Project scanner records into the JSON vocabulary shared by layout and playback. */

import { linkId } from '../links.js'
import { quoted, timeline } from '../story/compile.js'

function emphasis({ nodes, edges, steps }) {
  const explicit = edges.filter((edge) => edge.weight === 'thick')
  const key = (edge) => edge.from + '>' + edge.to
  if (steps.length) return { resting: [] }
  if (explicit.length) return { resting: explicit.map(key) }
  if (nodes.length < 2 || edges.length !== nodes.length - 1 || edges.some((edge) => edge.style !== 'solid'))
    return { resting: [] }
  const outgoing = new Map(edges.map((edge) => [edge.from, edge.to]))
  const incoming = new Set(edges.map((edge) => edge.to))
  if (outgoing.size !== edges.length || incoming.size !== edges.length) return { resting: [] }
  const start = nodes.find((node) => !incoming.has(node.id))
  const visited = new Set()
  for (let current = start?.id; current && !visited.has(current); current = outgoing.get(current)) {
    visited.add(current)
  }
  return { resting: visited.size === nodes.length ? edges.map(key) : [] }
}

function components(graph, story, locate) {
  const nodes = new Map(
    graph.nodes.map(({ id, label, shape, group, idRange, labelRange }) => [
      id,
      {
        id,
        label,
        shape,
        group,
        range: locate(idRange),
        labelRange: labelRange && locate(labelRange),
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
    id: linkId(from, to),
    from,
    to,
    label,
    style,
    weight,
    heavy: heavy.has(from + '>' + to),
    range: locate(range),
    labelRange: labelRange && locate(labelRange),
  }))
  const groups = graph.groups.map(({ id, label, nodes, idRange, labelRange }) => ({
    id,
    label,
    nodes,
    inside: 0,
    range: locate(idRange),
    labelRange: labelRange && locate(labelRange),
  }))
  const story = timeline(graph)
  return {
    path: declaration?.args[0] ?? 'diagram',
    title: quoted(declaration?.args[1]),
    summary: quoted(summary?.args[0]),
    range,
    pathRange: declaration && locate(declaration.argumentRanges[0]),
    actions: graph.actions.map(({ name, args, range, argumentRanges }) => ({
      name,
      args,
      range: locate(range),
      argumentRanges: argumentRanges.map(locate),
    })),
    mentions: graph.mentions.map(({ id, range }) => ({ id, range: locate(range) })),
    direction: graph.direction,
    groups,
    edges,
    nodes: components(graph, story, locate),
    story,
  }
}
