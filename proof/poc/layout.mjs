/** Compose measured plates in article space with ELK Layered. */
import ELK from 'elkjs/lib/elk.bundled.js'
import {SourceError} from './contract.mjs'
import {labelWidth, measureBox, preferredWidth} from './measure.mjs'
import {connect, trace} from './routes.mjs'

const elk = new ELK()
const margin = 12
const portPitch = 16

function ranksOf(view) {
  const remaining = new Set(view.nodes.map(node => node.id))
  const ranks = []
  while (remaining.size) {
    const blocked = new Set(view.edges.filter(edge => remaining.has(edge.from)).map(edge => edge.to))
    const rank = view.nodes.filter(node => remaining.has(node.id) && !blocked.has(node.id))
    if (!rank.length) throw new SourceError('The graph contains a cycle.', 'Remove the return link.')
    ranks.push(rank)
    for (const node of rank) remaining.delete(node.id)
  }
  return ranks
}

function desktop(view, ranks, width, nodes) {
  const widths = ranks.map(rank => Math.max(...rank.map(node => preferredWidth(node, nodes))))
  const gaps = ranks.length - 1
  const available = () => width - margin * 2 - widths.reduce((total, w) => total + w, 0)
  const labeled = view.edges.filter(edge => edge.label)
  const runway = Math.max(0, ...labeled.map(edge => {
    const branches = view.edges.filter(other => other.from === edge.from).length
    const lanes = Math.floor((branches - 1) / 2)
    return labelWidth(edge.label) + 24 + lanes * 12
  }))
  const minimum = Math.max(56, runway + 18)
  if (available() < minimum * gaps) {
    for (const [i, rank] of ranks.entries()) {
      widths[i] = Math.min(widths[i], rank.some(node => node.rows.length) ? 228 : 172)
    }
  }
  if (available() < minimum * gaps) return null
  const gap = gaps ? Math.min(Math.max(144, minimum), Math.floor(available() / gaps)) : 0
  const stub = Math.min(48, Math.floor(gap / 3), gap - runway)
  return {widths, gap, stub, down:false}
}

function plates(ranks, nodes, edges, widths) {
  return ranks.flatMap((rank, i) => {
    const boxes = rank.map(node => measureBox(node, nodes, widths[i]))
    const heights = boxes.map(box => {
      const incoming = edges.filter(e => e.to === box.id).length
      const outgoing = edges.filter(e => e.from === box.id).length
      return Math.max(box.h, (Math.max(incoming, outgoing) + 1) * portPitch, 48)
    })
    const h = Math.max(...heights)
    return boxes.map(box => ({...box, h}))
  })
}

function options({down, gap, stub, balanced}) {
  return {
    'elk.algorithm':'layered',
    'elk.direction':down ? 'DOWN' : 'RIGHT',
    'elk.edgeRouting':'ORTHOGONAL',
    'elk.padding':`[top=16,left=${margin},bottom=16,right=${margin}]`,
    'elk.spacing.nodeNode':'20',
    'elk.spacing.edgeNode':'16',
    'elk.spacing.edgeEdge':'12',
    'elk.layered.spacing.nodeNodeBetweenLayers':String(gap),
    'elk.layered.spacing.edgeNodeBetweenLayers':String(stub),
    'elk.layered.spacing.edgeEdgeBetweenLayers':'12',
    'elk.layered.nodePlacement.bk.fixedAlignment':balanced ? 'BALANCED' : 'NONE',
    'elk.layered.considerModelOrder.strategy':'NODES_AND_EDGES',
    'elk.layered.crossingMinimization.forceNodeModelOrder':'true'
  }
}

async function arrange(boxes, links, policy, ranks) {
  const layer = new Map(ranks.flatMap((rank, i) => rank.map(node => [node.id, i])))
  const graph = connect(boxes, links, policy.down, layer)
  // Align the main path of a bypass. Balancing it against the long route adds two bends.
  const balanced = !policy.down && links.every(edge => layer.get(edge.to) === layer.get(edge.from) + 1)
  try {
    return await elk.layout({...graph, layoutOptions:options({...policy, balanced})})
  } catch (cause) {
    throw new SourceError('The preview could not place this graph.', 'Try fewer branches.', 1, 1, {cause})
  }
}

function project(view, width, boxes, graph) {
  const offset = Math.floor((width - graph.width) / 2)
  const height = Math.ceil(graph.height)
  const placed = boxes.map((box, i) => {
    const {x, y} = graph.children[i]
    return {...box, x:x + offset, y}
  })
  const routes = trace(view.edges, graph.edges, offset, placed, width, height)
  return {width, height, boxes:placed, routes}
}

async function stacked(view, width, ranks, nodes) {
  const stack = ranks.flat().map(node => [node])
  let w = Math.min(320, width - margin * 2)
  const policy = {down:true, stub:18, gap:view.edges.some(edge => edge.label) ? 48 : 36}
  while (w >= 152) {
    const boxes = plates(stack, nodes, view.edges, stack.map(() => w))
    const graph = await arrange(boxes, view.edges, policy, ranks)
    if (graph.width <= width) return project(view, width, boxes, graph)
    w -= Math.ceil(graph.width - width)
  }
  throw new SourceError('The side routes leave too little room for the plates.', 'Widen the preview or remove a branch.')
}

/**
 * Lay out one compiled view in a 288 to 1120 CSS pixel article slot.
 * @throws {SourceError} When the slot or graph cannot fit the measured content and routes.
 */
export async function layout(view, width) {
  if (!Number.isInteger(width) || width < 288 || width > 1120) {
    throw new SourceError('The preview width is outside the supported range.', 'Use a whole number from 288 to 1120 pixels.')
  }
  const nodes = new Map(view.nodes.map(node => [node.id, node]))
  const ranks = ranksOf(view)
  const policy = desktop(view, ranks, width, nodes)
  if (policy) {
    const boxes = plates(ranks, nodes, view.edges, policy.widths)
    const graph = await arrange(boxes, view.edges, policy, ranks)
    if (graph.width <= width) return project(view, width, boxes, graph)
  }
  return stacked(view, width, ranks, nodes)
}
