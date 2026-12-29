/** Translate measured nodes to ELK's layered model. Engine identifiers never escape. */
import { heading } from '../contract.js'
import { circular } from '../outline.js'
import { connect } from './ports.mjs'
import { textWidth } from './measure.mjs'
import { usesGroupTree } from './nesting.js'
import { quickSearch } from './size.js'
import { solveTree } from './tree.js'

const loopSpacing = '22'

function options({ across, compact, layered, ordered, gap, bound, tight, snug, tall, wrap, quick }, search) {
  const margin = tight ? 6 : 10
  const lane = tight ? '10' : '12'
  return {
    'elk.algorithm': 'layered',
    'elk.direction': across ? 'RIGHT' : 'DOWN',
    'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.padding': `[top=${12 + tall},left=${margin},bottom=${12 + tall},right=${margin}]`,
    'elk.spacing.nodeNode': String((compact ? 18 : 28) + (across ? tall : 0)),
    'elk.spacing.edgeNode': '14',
    'elk.spacing.nodeSelfLoop': loopSpacing,
    'elk.spacing.edgeEdge': '12',
    'elk.spacing.portPort': '16',
    'elk.layered.spacing.nodeNodeBetweenLayers': String(gap),
    'elk.layered.spacing.edgeNodeBetweenLayers': snug ? '12' : tight ? '16' : '20',
    'elk.layered.spacing.edgeEdgeBetweenLayers': lane,
    'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST',
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.crossingMinimization.forceNodeModelOrder': String(ordered),
    'elk.layered.crossingMinimization.greedySwitchHierarchical.type': 'TWO_SIDED',
    'elk.layered.nodePlacement.bk.fixedAlignment': across && ordered ? 'BALANCED' : 'NONE',
    ...(layered
      ? {
          'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
          'elk.layered.layering.coffmanGraham.layerBound': String(bound),
          'elk.layered.nodePlacement.strategy': quick ? 'LINEAR_SEGMENTS' : 'NETWORK_SIMPLEX',
          // Links turn more often the quick way. Looking longer for an order with few crossings makes up for some.
          ...(quick && { 'elk.layered.thoroughness': String(search) }),
          'elk.layered.nodePromotion.strategy': 'NIKOLOV',
        }
      : {}),
    // Folds a long chain into rows, toward this ratio of width to height. Looking back for a place to cut keeps
    // the last row from holding only the end of the diagram.
    ...(wrap && {
      'elk.layered.wrapping.strategy': 'MULTI_EDGE',
      'elk.layered.wrapping.validify.strategy': 'LOOK_BACK',
      'elk.aspectRatio': String(wrap),
    }),
  }
}

function directedGraph(boxes, edges, across, plain) {
  const ports = new Map(boxes.map((b) => [b.id, []]))
  function port(node, id, side) {
    ports.get(node).push({ id, width: 0, height: 0, layoutOptions: { 'elk.port.side': side } })
    return id
  }
  const links = edges.map(({ from, to, label, text }, i) => ({
    id: 'e' + i,
    sources: [port(from, 'out' + i, from === to || across ? 'EAST' : 'SOUTH')],
    targets: [port(to, 'in' + i, from === to ? 'EAST' : across ? 'WEST' : 'NORTH')],
    labels: text ? [{ text: label, width: text.w + 6, height: text.rise ? 20 + text.rise : plain ? 2 : 20 }] : [],
  }))
  const children = boxes.map(({ id, w, h }, i) => ({
    id: 'n' + i,
    width: w,
    height: h,
    ports: ports.get(id),
    layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE' },
  }))
  return { id: 'diagram', children, edges: links }
}

/** ELK puts the parts in a group 20 px apart, which has no room for a mark at both ends of a link. */
const markedGap = { 'elk.layered.spacing.nodeNodeBetweenLayers': '44', 'elk.layered.spacing.edgeNodeBetweenLayers': '16' }

/**
 * ELK also leaves only 10 px between a part and the first turn of a link, and an arrow needs 12. Crowded
 * graphs meet that. The others keep their drawings.
 */
const roomySpacing = {
  ...markedGap,
  'elk.spacing.edgeNode': '14',
  'elk.spacing.edgeEdge': '12',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
}

function nest(graph, { nodes, groups, edges }, boxes, { reserve, tight, roomy }) {
  const side = tight ? 10 : 14
  const member = new Set()
  const shapeOf = new Map(nodes.map((node) => [node.id, node.shape]))
  const clusters = groups.map((group, i) => {
    const inset = reserve ? textWidth(heading(group)) + 24 : side
    const children = group.nodes.map((id) => {
      const node = graph.children[boxes.findIndex((box) => box.id === id)]
      member.add(node.id)
      return node
    })
    return {
      id: 'g' + i,
      children,
      layoutOptions: {
        ...(roomy && roomySpacing),
        ...(edges.some((e) => e.ends && [e.from, e.to].every((id) => group.nodes.includes(id))) && markedGap),
        // The other parts are at least as wide as the title. A circle isn't, so the group has to be.
        ...(group.nodes.some((id) => circular(shapeOf.get(id))) && {
          'elk.nodeSize.constraints': 'MINIMUM_SIZE',
          'elk.nodeSize.minimum': `(${textWidth(heading(group)) + 28}, 0)`,
          'elk.contentAlignment': 'H_CENTER',
        }),
        'elk.spacing.nodeSelfLoop': loopSpacing,
        'elk.padding': '[top=36,left=' + inset + ',bottom=14,right=' + side + ']',
      },
    }
  })
  graph.children = [...clusters, ...graph.children.filter((n) => !member.has(n.id))]
}

/**
 * ELK has no minimum link length. Give it a parallel path through one tiny part per extra layer.
 * Projection reads only the original boxes and links. A group with its own direction runs separately,
 * so each placement takes only paths with both ends in it.
 */
function spaceLayers(graph, { edges, spacers = [], groups }, boxes) {
  const paths = [...edges.filter((edge) => edge.length), ...spacers]
  if (!paths.length) return
  const ids = new Map(boxes.map(({ id }, i) => [id, 'n' + i]))
  groups.forEach(({ id }, i) => ids.set(id, 'g' + i))
  const parents = new Map()
  function visit(parent, outer = []) {
    const around = [parent, ...outer]
    for (const child of parent.children ?? []) {
      parents.set(child.id, around)
      if (child.children) visit(child, around)
    }
  }
  visit(graph)
  for (const [i, { from, to, length }] of paths.entries()) {
    let source = ids.get(from)
    const target = ids.get(to)
    if (source === target || !parents.has(source) || !parents.has(target)) continue
    const parent = parents.get(source).find((group) => parents.get(target).includes(group))
    for (let step = 1; step <= length; step++) {
      const id = 'space-' + i + '-' + step
      const next = step === length ? target : id
      if (next !== target) parent.children.push({ id, width: 1, height: 1 })
      graph.edges.push({ id: 'path-' + id, sources: [source], targets: [next] })
      source = next
    }
  }
}

/**
 * Solve orthogonal placement with independent ports, retaining paths in authored order.
 * @param place - Runs the engine on one graph.
 * @throws {LayoutError} When the engine cannot resolve all requested connections.
 */
export async function solve(view, boxes, policy, place) {
  function arrange(graph) {
    if (!policy.phone) spaceLayers(graph, view, boxes)
    return place(graph)
  }
  const elk = options(policy, quickSearch(view))
  if (policy.structure || usesGroupTree(view)) return solveTree(view, boxes, { ...policy, options: elk }, arrange)
  const { fixed, layer, across } = policy
  const flat = policy.plain && !policy.textRoom
  const graph = fixed ? connect(boxes, view.edges, layer) : directedGraph(boxes, view.edges, across, flat)
  nest(graph, view, boxes, policy)
  graph.layoutOptions = elk
  return arrange(graph)
}
