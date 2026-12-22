import { heading, type Diagram } from '../contract.js'
import type { Frame } from '../story/sample.js'
import { names } from '../story/account.js'

/** Include disconnected parts, directed relations and the displayed outcome. */
export function describe(view: Diagram, frame: Frame) {
  const labels = names(view)
  const parts = view.nodes.map((n) =>
    [labels.get(n.id), n.subtitle, n.outside ? 'outside' : null, n.inside ? n.inside + ' inside' : null]
      .filter(Boolean)
      .join(' · '),
  )
  const relations = view.edges.map((e) =>
    [labels.get(e.from) + ' → ' + labels.get(e.to), e.label].filter(Boolean).join(' · '),
  )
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
