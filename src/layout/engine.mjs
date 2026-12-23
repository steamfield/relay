import { heading } from '../contract.js'
import { circular } from '../outline.js'
/** Translate measured nodes to ELK's layered model. Engine identifiers never escape. */
import ELK from 'elkjs/lib/elk.bundled.js'
import { connect } from './ports.mjs'
import { textWidth } from './measure.mjs'
import { LayoutError } from './error.js'
import { usesGroupTree } from './nesting.js'
import { solveTree } from './tree.js'

const elk = new ELK()
const loopSpacing = '22'

function options({ across, compact, layered, ordered, gap, bound, tight, snug, tall }) {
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
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.crossingMinimization.forceNodeModelOrder': String(ordered),
    'elk.layered.crossingMinimization.greedySwitchHierarchical.type': 'TWO_SIDED',
    'elk.layered.nodePlacement.bk.fixedAlignment': across && ordered ? 'BALANCED' : 'NONE',
    ...(layered
      ? {
          'elk.layered.layering.strategy': 'COFFMAN_GRAHAM',
          'elk.layered.layering.coffmanGraham.layerBound': String(bound),
          'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
          'elk.layered.nodePromotion.strategy': 'NIKOLOV',
        }
      : {}),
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
 * Solve orthogonal placement with independent ports, retaining paths in authored order.
 * @throws {LayoutError} When the engine cannot resolve all requested connections.
 */
export async function solve(view, boxes, policy) {
  if (usesGroupTree(view)) return solveTree(view, boxes, { ...policy, options: options(policy) }, place)
  const { fixed, layer, across } = policy
  const graph = fixed ? connect(boxes, view.edges, layer) : directedGraph(boxes, view.edges, across, policy.plain)
  nest(graph, view, boxes, policy)
  graph.layoutOptions = options(policy)
  return place(graph)
}

async function place(graph) {
  try {
    return await elk.layout(graph)
  } catch (cause) {
    throw new LayoutError('The graph could not be placed.', 'Try fewer branches or a wider slot.', { cause })
  }
}
