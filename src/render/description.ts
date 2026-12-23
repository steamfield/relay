/** Describes the view and its current step for readers without the drawing. */
import { endsOf, heading, oneLine, type Diagram, type Edge, type End } from '../contract.js'
import type { Frame } from '../story/sample.js'
import { names } from '../story/account.js'

function endpoints(edge: Edge, labels: Map<string, string>) {
  const { from, to } = endsOf(edge)
  const start = labels.get(edge.from)!
  const end = labels.get(edge.to)!
  const arrow = (kind: End) =>
    kind === 'arrow' || kind === 'open' || kind === 'half-top' || kind === 'half-bottom'
  const mark = (kind: End, name: string) =>
    kind === 'circle' || kind === 'cross' ? kind + ' at ' + name : ''
  const direction = arrow(from) ? (arrow(to) ? ' ↔ ' : ' ← ') : arrow(to) ? ' → ' : ' — '
  return [start + direction + end, mark(from, start), mark(to, end)]
    .filter(Boolean)
    .join(' · ')
}

function relations(view: Diagram, labels: Map<string, string>) {
  if (!view.sequence)
    return view.edges.map((edge) => [endpoints(edge, labels), oneLine(edge.label)].filter(Boolean).join(' · '))
  const edges = new Map(view.edges.map((edge) => [edge.id, edge]))
  const messages: string[] = []
  for (const item of view.sequence.items) {
    if (item.type !== 'message') continue
    const edge = edges.get(item.key)!
    const prefix = item.number ? item.number + '  ' : ''
    const words = edge.label ? ': ' + oneLine(edge.label) : ''
    messages.push(prefix + endpoints(edge, labels) + words)
  }
  return messages
}

// Authored summaries, descriptions and messages can carry their own punctuation.
function sentence(text: string, part: string) {
  return text + (/[.!?…]$/.test(text) ? ' ' : '. ') + part
}

/** Include disconnected parts, directed relations and the displayed outcome. */
export function describe(view: Diagram, frame: Frame) {
  const labels = names(view)
  const parts = view.nodes.map((n) =>
    [labels.get(n.id), n.subtitle, n.outside ? 'outside' : null, n.inside ? n.inside + ' inside' : null]
      .filter(Boolean)
      .join(' · '),
  )
  const groups = view.groups.map((g) => heading(g) + ' — ' + g.nodes.map((n) => labels.get(n)).join(', '))
  const links = relations(view, labels)
  const inventory = view.sequence
    ? [view.accessible?.description ?? '', parts.join(', '), ...groups, ...links].filter(Boolean).reduce(sentence)
    : [parts.join(', '), ...groups, links.join('. ')].filter(Boolean).join('. ')
  const record = view.transcript.find((entry) => entry.id === frame.step)
  const title =
    view.accessible?.title || view.title || frame.caption || [...labels.values()].slice(0, 3).join(' · ')
  const description = [view.summary, inventory, record?.caption, ...(record?.events ?? []), record?.outcome]
    .flatMap((part) => part || [])
    .reduce(sentence)
  return { title, inventory, description, record }
}
