/** Derive the text alternative and compact memberships from the same settled writes. */
import { oneLine, type Diagram, type Facts, type Part, type Step, type View } from '../contract.js'
import { linkEnds, partsWithin } from '../groups.js'
import { linkBetween } from '../links.js'
import { sample } from './sample.js'

/** What an outline says a part is, whatever kind it has. */
const roles: Partial<Record<Part['shape'], string>> = { cylinder: 'store', pipe: 'queue', note: 'note' }

/** Tell parts and groups with the same visible name apart. */
export function names(view: View) {
  const labels = linkEnds(view)
  const visible = [...labels.values()].map(oneLine)
  const repeated = (label: string) => visible.indexOf(label) !== visible.lastIndexOf(label)
  for (const group of view.groups)
    if (repeated(group.label)) labels.set(group.id, group.label + ' (group, ' + group.id + ')')
  for (const node of view.nodes) {
    const label = oneLine(node.label)
    const same = view.nodes.some((other) => other !== node && oneLine(other.label) === label)
    const group = view.groups.find((g) => g.id === node.group)
    const role = roles[node.shape] ?? node.kind
    const qualifier = [group?.label, role, node.id].filter(Boolean).join(', ')
    labels.set(node.id, same ? label + ' (' + qualifier + ')' : label)
  }
  return labels
}

function describe(view: View, facts: Facts, labels: Map<string, string>) {
  return view.nodes
    .flatMap((n) => {
      const fact = facts[n.id]
      if (!n.status && !n.owners.length) return []
      const group = view.groups.find((g) => g.id === n.group)
      const location = group && fact.state === 'waiting' ? ' in ' + group.label : ''
      const state = n.status ? [fact.state + location, fact.detail] : []
      const owner = n.owners.length ? (fact.owner ? 'held by ' + labels.get(fact.owner) : 'free') : ''
      return [labels.get(n.id) + ' — ' + [...state, owner].filter(Boolean).join(', ')]
    })
    .join('. ')
}

function events(view: View, step: Step, labels: Map<string, string>) {
  // A message in a sequence always says what its line says, so the story doesn't repeat the words.
  const words = new Map(view.sequence && view.edges.map((edge) => [edge.id, oneLine(edge.label)]))
  return step.timed.flatMap((phase) => {
    const records = phase.transfers.map((t) => {
      const verb =
        t.tone === 'blocked' ? 'Blocked' : t.tone === 'attention' ? 'Delivered for attention' : 'Delivered'
      return [labels.get(t.from) + ' → ' + labels.get(t.to), t.label || words.get(t.key), verb].filter(Boolean).join(' · ')
    })
    for (const [id, field, value, detail] of phase.writes) {
      const change =
        field === 'owner'
          ? value
            ? 'held by ' + labels.get(value)
            : 'released'
          : [value, detail].filter(Boolean).join(' · ')
      records.push(labels.get(id) + ' — ' + change)
    }
    return records
  })
}

/** Keep prior owners visible on release and show refused requests with the actual holder. */
function neighborhood(view: View, step: Step) {
  const nodes = new Set<string>(),
    routes = new Set<string>()
  function hold(resource: string, owner: string) {
    nodes.add(resource).add(owner)
    // A resolved view always has this link. Without one, the scene check names the missing route.
    const link = linkBetween(view.edges, owner, resource)
    if (link) routes.add(link.id)
  }
  for (const [id, fact] of Object.entries(step.checkpoint)) {
    if (fact.owner) hold(id, fact.owner)
    if (fact.state === 'waiting' || fact.state === 'running') nodes.add(id)
  }
  for (const phase of step.timed) {
    for (const t of phase.transfers) {
      for (const end of [t.from, t.to])
        for (const id of partsWithin(view.groups, end)) nodes.add(id)
      routes.add(t.key)
    }
    for (const [id, field, value] of phase.writes) {
      nodes.add(id)
      if (field === 'owner' && value) hold(id, value)
    }
  }
  const members = view.nodes.filter((n) => !nodes.size || nodes.has(n.id)).map((n) => n.id)
  return { nodes: members, routes: [...routes].sort() }
}

/** Membership refers to compact coordinates by ID, so identical neighborhoods share geometry. */
export function focusAreas(steps: readonly Step[], areaOf: (step: Step) => ReturnType<typeof neighborhood>) {
  const groups = new Map<string, Diagram['focus'][number]>()
  for (const step of steps) {
    const area = areaOf(step)
    const key = JSON.stringify(area)
    const entry = groups.get(key) ?? { ...area, steps: [] as string[] }
    entry.steps.push(step.id)
    groups.set(key, entry)
  }
  return [...groups.values()]
}

/** Writes the text version of a story, and which parts a phone shows in each step. */
export function account(view: View): Pick<Diagram, 'focus' | 'transcript'> {
  const labels = names(view)
  const steps = view.story?.steps ?? []
  const transcript = steps.map((step) => {
    const facts = sample(view, step.settleAt).facts
    return {
      id: step.id,
      caption: step.caption,
      events: events(view, step, labels),
      outcome: describe(view, facts, labels),
    }
  })
  return { focus: focusAreas(steps, (step) => neighborhood(view, step)), transcript }
}
