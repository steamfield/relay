/** Project scanner records into the JSON vocabulary shared by layout and playback. */

import { quoted, timeline } from '../story/compile.js'
import { placeStyles } from './mermaid/styles.js'
import { placedWarning } from './notices.js'

function emphasis({ nodes, edges, steps, groups }) {
  const explicit = edges.filter((edge) => edge.weight === 'thick')
  if (steps.length) return { resting: [] }
  if (explicit.length) return { resting: explicit.map((edge) => edge.id) }
  if (nodes.length < 2 || edges.length !== nodes.length - 1 || edges.some((edge) => edge.style !== 'solid'))
    return { resting: [] }
  if (groups.some(({ id }) => edges.some(({ from, to }) => from === id || to === id))) return { resting: [] }
  const outgoing = new Map(edges.map((edge) => [edge.from, edge.to]))
  const incoming = new Set(edges.map((edge) => edge.to))
  if (outgoing.size !== edges.length || incoming.size !== edges.length) return { resting: [] }
  const start = nodes.find((node) => !incoming.has(node.id))
  const visited = new Set()
  for (let current = start?.id; current && !visited.has(current); current = outgoing.get(current)) {
    visited.add(current)
  }
  return { resting: visited.size === nodes.length ? edges.map((edge) => edge.id) : [] }
}

function components(graph, story, locate) {
  const nodes = new Map(
    graph.nodes.map(({
      id, label, shape, group, mark, attached, sections, subtitle = '', kind = 'service',
      href, idRange, labelRange, declared,
    }) => [
      id,
      {
        id,
        label,
        shape,
        group,
        range: locate(idRange),
        labelRange: labelRange && locate(labelRange),
        ...((graph.plan || graph.picture) && !declared && { generated: true }),
        kind,
        ...(mark && { mark }),
        ...(attached && { attached }),
        ...(sections && { sections }),
        subtitle,
        rows: [],
        outside: false,
        inside: null,
        status: false,
        owners: [],
        details: [],
        ...(href && { href }),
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
          if (!graph.sequence && detail && !node.details.includes(detail)) node.details.push(detail)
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
  const heavy = new Set(graph.type ? [] : emphasis(graph).resting)
  const edges = graph.edges.map(({
    id, from, to, label, ends, endWords, relation, style, weight, length, labelRange, range,
  }) => ({
    id,
    from,
    to,
    label,
    ...(ends && { ends }),
    ...(endWords && { endWords }),
    ...(relation && { relation }),
    style,
    weight,
    ...(length && { length }),
    heavy: heavy.has(id),
    range: locate(range),
    labelRange: labelRange && locate(labelRange),
  }))
  const groups = graph.groups.map(({
    id, label, nodes, parent, region, direction, idRange, labelRange, generated,
  }) => ({
    id,
    label,
    nodes,
    inside: null,
    ...(parent && { parent }),
    ...(region && { region }),
    ...(direction && { direction }),
    ...(generated && { generated }),
    range: locate(idRange),
    labelRange: labelRange && locate(labelRange),
  }))
  const story = timeline(graph)
  const legend = graph.metadata
    .filter((action) => action.name === 'legend')
    .map(({ args: [name, words] }) => ({ name, label: quoted(words) }))
  const { styles, notes } = placeStyles(graph.styles, graph.edges, legend, locate)
  const named = (names) => names.map(({ id, range }) => ({ id, range: locate(range) }))
  return {
    path: declaration?.args[0] ?? 'diagram',
    title: quoted(declaration?.args[1]) || graph.title,
    summary: quoted(summary?.args[0]),
    range,
    fence: block.fence ?? range,
    pathRange: declaration && locate(declaration.argumentRanges[0]),
    pathSegments: declaration && named(declaration.segments),
    warnings: graph.warnings.map((notice) => placedWarning(notice, locate)),
    notes: [...notes, ...(graph.skipped ?? [])],
    actions: graph.actions.map(({ name, args, range, argumentRanges, segments }) => ({
      name,
      args,
      range: locate(range),
      argumentRanges: argumentRanges.map(locate),
      ...(name === 'same' && { segments: named(segments) }),
    })),
    ...(graph.requested?.length && {
      requested: graph.requested.map(({ task, paths, range }) => ({
        task: { id: task.id, range: locate(task.range) },
        paths: paths.map(({ segments, range }) => ({ segments: named(segments), range: locate(range) })),
        range: locate(range),
      })),
    }),
    mentions: named(graph.mentions),
    ...(graph.type && { type: graph.type }),
    ...(graph.plan && { plan: graph.plan }),
    ...(graph.picture && {
      picture: {
        ...graph.picture,
        own: graph.picture.own.map((color) => ({ ...color, range: locate(color.range) })),
      },
    }),
    ...(graph.sequence && { sequence: graph.sequence }),
    ...(graph.anyDirection && { anyDirection: graph.anyDirection }),
    ...(graph.accessible && { accessible: graph.accessible }),
    ...(graph.spacers?.length && { spacers: graph.spacers }),
    ...(styles && { styles }),
    direction: graph.direction,
    groups,
    edges,
    nodes: components(graph, story, locate),
    story,
  }
}
