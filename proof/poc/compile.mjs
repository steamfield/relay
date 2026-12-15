/** Resolve the Markdown proof's single diagram or adjacent pair into views. */
import MarkdownIt from 'markdown-it'
import {scan, emphasis} from '../../experiments/003/scanner.mjs'
import {SourceError} from './contract.mjs'
import {quoted, timeline} from './timeline.mjs'

const markdown = new MarkdownIt()
const kinds = ['service', 'client', 'worker']
const kindRepair = 'Choose ' + kinds.join(', ') + '.'
const linkRepair = 'Use a --> b or a -->|label| b.'
const fenceRepair = 'Paste a flowchart LR inside a mermaid fence.'

/** Adapt the 005 Markdown host, keeping all Mermaid fences and their token order. */
function fences(source) {
  const blocks = []
  markdown.parse(source, {}).forEach((token, index) => {
    if (token.type !== 'fence' || token.info.trim().split(/\s+/)[0] !== 'mermaid') return
    const [start, end] = token.map
    blocks.push({start, end, index, content: token.content, marker: token.markup})
  })
  return blocks
}

/** @throws {SourceError} When the fence or its graph cannot be read. */
function parseBlock({start, end, content, marker}, lines) {
  const openingColumn = lines[start].indexOf(marker) + 1
  // Markdown-it includes an unclosed block's final line in its content.
  const bodyLines = content.split('\n')
  if (bodyLines.length !== end - start - 1 || (content && !content.endsWith('\n'))) {
    throw new SourceError('Unclosed mermaid fence.', 'Close the fence with ' + marker + '.', start + 1, openingColumn)
  }
  if (!content.trim()) throw new SourceError('Empty mermaid fence.', fenceRepair, start + 1, openingColumn)
  const locate = ({line, column}) => {
    const original = lines[start + line]
    const stripped = bodyLines[line - 1]
    const prefix = original.length - stripped.length
    return {line:start + line + 1, column:Math.max(1, prefix + column)}
  }
  const fail = (range, message, repair, cause) => {
    const {line,column} = locate(range)
    throw new SourceError(message, repair, line, column, {cause})
  }
  const nul = lines.slice(start + 1, end - 1).findIndex(line => line.includes('\0'))
  if (nul >= 0) {
    const line = start + nul + 2
    throw new SourceError('Unexpected null character.', 'Remove the control character.', line, lines[line - 1].indexOf('\0') + 1)
  }
  let graph
  try {
    graph = scan(content.replace(/\n$/, ''))
  } catch (error) {
    if (!error.diagnostic?.range) throw error
    const {range, message, repair} = error.diagnostic
    fail(range, message, localRepair(message, repair), error)
  }
  validate(graph, fail)
  const declaration = graph.metadata.find(item => item.name === 'view')
  return {graph, fail, declaration, locate}
}

// Some scanner repairs suggest features this proof cannot display.
function localRepair(message, repair) {
  if (message === 'Unsupported kind value.') return kindRepair
  if (message === 'Expected a spaced directed connector.') return linkRepair
  if (message === 'Expected a flowchart header.') return 'Use flowchart LR.'
  return repair
}

function cycleEdge(edges) {
  const paths = new Map()
  function reaches(node, target, seen = new Set()) {
    if (node === target) return true
    if (seen.has(node)) return false
    seen.add(node)
    return paths.get(node)?.some(next => reaches(next, target, seen))
  }
  for (const edge of edges) {
    if (reaches(edge.to, edge.from)) return edge
    if (!paths.has(edge.from)) paths.set(edge.from, [])
    paths.get(edge.from).push(edge.to)
  }
}

/** @throws {SourceError} For graph or story features outside the proof. */
function validate({direction, headerRange, groups, nodes, edges, steps, metadata}, fail) {
  if (direction !== 'LR') fail(headerRange, 'Only left-to-right diagrams are supported.', 'Use flowchart LR.')
  if (groups.length) fail(groups[0].range, 'Groups are unsupported.', 'Move the nodes outside the subgraph and remove its wrapper.')
  for (const node of nodes) {
    if (node.shape !== 'square') fail(node.range, 'Only rectangular nodes are supported.', 'Use id[Label].')
  }
  for (const edge of edges) {
    if (edge.style !== 'solid' || edge.weight !== 'normal') {
      fail(edge.range, 'Unsupported link style.', linkRepair)
    }
  }
  const cycle = cycleEdge(edges)
  if (cycle) fail(cycle.range, 'This link creates a cycle.', 'Remove the link or change its direction.')
  for (const item of metadata) {
    if (item.name === 'kind' && !kinds.includes(item.args[1])) {
      fail(item.argumentRanges[1], 'Unsupported kind value.', kindRepair)
    }
  }
  for (const step of steps) {
    for (const phase of step.phases) {
      const owner = phase.owners.values().next().value
      if (owner) fail(owner.range, 'Ownership is unsupported.', 'Remove the %%@owner command.')
    }
  }
}

function plates({nodes, metadata}, story) {
  const byId = new Map(nodes.map(({id, label}) => [id, {
    id, label, kind: 'service', subtitle: '', rows: [], outside: false, inside: 0, status: false, details: []
  }]))
  for (const {name, args: [id, ...values]} of metadata) {
    if (name === 'kind') byId.get(id).kind = values[0]
    if (name === 'subtitle') byId.get(id).subtitle = quoted(values[0])
    if (name === 'rows') {
      byId.get(id).rows = values
      for (const neighbor of values) byId.get(neighbor).status = true
    }
  }
  for (const step of story?.steps ?? []) {
    for (const phase of step.timed) {
      for (const [id, , , detail] of phase.writes) {
        const node = byId.get(id)
        node.status = true
        if (detail && !node.details.includes(detail)) node.details.push(detail)
      }
    }
  }
  return [...byId.values()]
}

function view({graph, declaration}, title = quoted(declaration?.args[1])) {
  const summary = quoted(graph.metadata.find(item => item.name === 'summary')?.args[0])
  const story = timeline(graph)
  const nodes = plates(graph, story)
  const heavyLinks = new Set(emphasis(graph).resting)
  const edges = graph.edges.map(({from, to, label}) => ({
    from, to, label, heavy: heavyLinks.has(from + '>' + to)
  }))
  return {title, summary, nodes, edges, story}
}

/** @throws {SourceError} When the second graph cannot be opened from the root. */
function interior(root, rootId, block) {
  const {graph, declaration, fail} = block
  if (!declaration || !rootId) {
    fail(declaration?.range ?? graph.headerRange, 'Two diagrams need a named parent and child.', 'Use %%@view root "Title" followed by %%@view root.node in the next fence.')
  }
  const [parent, target, extra] = declaration.args[0].split('.')
  const plate = root.nodes.find(node => node.id === target)
  const path = declaration.argumentRanges[0]
  if (parent !== rootId || !plate || extra) {
    fail(path, 'The second view must open a node of ' + rootId + '.', 'Use %%@view ' + rootId + '.' + root.nodes[0].id + ' or another parent node.')
  }
  if (graph.steps.length) fail(graph.steps[0].range, 'Child views must be static.', 'Remove the child steps and actions.')
  const neighbors = new Set()
  for (const {from, to} of root.edges) {
    if (from === target) neighbors.add(to)
    if (to === target) neighbors.add(from)
  }
  const child = view(block, plate.label)
  for (const node of child.nodes) node.outside = neighbors.has(node.id)
  plate.inside = child.nodes.filter(node => !node.outside).length
  if (!plate.inside) fail(path, 'Only outside neighbors appear in this view.', 'Add an internal node with its own ID.')
  return child
}

/**
 * Compile pasted Markdown to a JSON-safe root and optional child view.
 * @param locations Optional per-request map of view and link positions for layout diagnostics.
 * @throws {SourceError} For unsupported input, with a one-based Markdown location and repair.
 */
export function compile(source, locations) {
  if (typeof source !== 'string' || !source.trim()) throw new SourceError('Expected nonempty Markdown.', fenceRepair)
  const lines = source.split(/\r\n?|\n/)
  const [first, second, third] = fences(source)
  if (!first) throw new SourceError('No mermaid fence found.', fenceRepair)
  if (third) throw new SourceError('Too many mermaid fences.', 'Keep one root and at most one child.', third.start + 1)
  const parent = parseBlock(first, lines)
  const rootId = parent.declaration?.args[0]
  if (rootId?.includes('.')) {
    parent.fail(parent.declaration.argumentRanges[0], 'A child view needs a parent.', 'Place the parent fence immediately before this one.')
  }
  const root = view(parent)
  if (locations) rememberLocations(locations, root, parent)
  if (!second) return {root, child: null}
  const gap = lines.slice(first.end, second.start)
  if (second.index !== first.index + 1 || gap.some(line => !/^[>\s]*$/.test(line))) {
    throw new SourceError('The diagrams are separated.', 'Place the child immediately after its parent with only blank lines between.', second.start + 1)
  }
  const block = parseBlock(second, lines)
  const child = interior(root, rootId, block)
  if (locations) rememberLocations(locations, child, block)
  return {root, child}
}

function rememberLocations(locations, view, {graph, locate}) {
  const links = new Map(graph.edges.map(edge => [
    edge.from + '>' + edge.to, locate(edge.labelRange ?? edge.range)
  ]))
  locations.set(view, {header:locate(graph.headerRange), links})
}
