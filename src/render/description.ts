/** Describes the view and its current step for readers without the drawing. */
import { endsOf, heading, oneLine, type Diagram, type Edge, type End } from '../contract.js'
import type { Frame } from '../story/sample.js'
import { names } from '../story/account.js'

function relation(edge: Edge, labels: Map<string, string>) {
  const { from, to } = endsOf(edge)
  const start = labels.get(edge.from)!
  const end = labels.get(edge.to)!
  const arrow = (kind: End) => kind === 'arrow' || kind === 'open'
  const mark = (kind: End, name: string) =>
    kind === 'circle' || kind === 'cross' ? kind + ' at ' + name : ''
  const direction = arrow(from) ? (arrow(to) ? ' ↔ ' : ' ← ') : arrow(to) ? ' → ' : ' — '
  return [start + direction + end, mark(from, start), mark(to, end), oneLine(edge.label)]
    .filter(Boolean)
    .join(' · ')
}

/** Include disconnected parts, directed relations and the displayed outcome. */
export function describe(view: Diagram, frame: Frame) {
  const labels = names(view)
  const parts = view.nodes.map((n) =>
    [labels.get(n.id), n.subtitle, n.outside ? 'outside' : null, n.inside ? n.inside + ' inside' : null]
      .filter(Boolean)
      .join(' · '),
  )
  const relations = view.edges.map((edge) => relation(edge, labels))
  const groups = view.groups.map((g) => heading(g) + ' — ' + g.nodes.map((n) => labels.get(n)).join(', '))
  const inventory = [parts.join(', '), ...groups, relations.join('. ')].filter(Boolean).join('. ')
  const record = view.transcript.find((entry) => entry.id === frame.step)
  const title = view.title || frame.caption || [...labels.values()].slice(0, 3).join(' · ')
  const description = [view.summary, inventory, record?.caption, ...(record?.events ?? []), record?.outcome]
    .flatMap((part) => part || [])
    // Authored summaries usually carry their own punctuation.
    .reduce((text, part) => text + (/[.!?…]$/.test(text) ? ' ' : '. ') + part)
  return { title, inventory, description, record }
}
