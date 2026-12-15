/** Read only the three agreed treatments from their original Markdown. */
import { readFileSync } from 'node:fs'
import { scan } from '../../003/scanner.mjs'
import { encode } from '../../004/fixtures.mjs'

const source = readFileSync(new URL('../../../Scenarios.md', import.meta.url), 'utf8')
const fences = [...source.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)]
const decode = (text) => (text ? JSON.parse(text) : '')
const actions = (entries) => Array.from(entries.values(), (action) => action.args)

function phase({ sends, states, owners }) {
  return {
    sends: actions(sends).map(([from, , to, label, tone]) => ({
      from,
      to,
      label: decode(label),
      tone: tone || '',
    })),
    writes: [
      ...actions(states).map(([id, state, detail]) => [id, 'state', state, decode(detail)]),
      ...actions(owners).map(([id, owner]) => [id, 'owner', owner === '-' ? null : owner]),
    ],
  }
}

function project(name, body) {
  const { nodes, edges, metadata, groups, steps } = scan(body)
  const meta = (key, id) => metadata.find((m) => m.name === key && m.args[0] === id)?.args.slice(1)
  const resources = new Set(steps.flatMap((step) => step.phases.flatMap((p) => [...p.owners.keys()])))
  const timeline = encode(
    {
      nodes: nodes.map((n) => n.id),
      routes: Object.fromEntries(edges.map((e) => [e.from + '>' + e.to, 1])),
      poster: metadata.find((m) => m.name === 'poster').args[0],
      steps: steps.map(({ id, caption, duration, phases }) => ({
        id,
        caption,
        duration: duration ?? 3200,
        phases: phases.map(phase),
      })),
    },
    'writes',
  )
  return {
    name,
    timeline,
    nodes: nodes.map(({ id, label, group }) => ({
      id,
      label,
      group,
      subtitle: decode(meta('subtitle', id)?.[0]),
      resource: resources.has(id),
      rows: meta('rows', id) || [],
    })),
    edges: edges.map(({ from, to, style, label }) => ({ from, to, style, label })),
    groups: groups.map(({ id, label, nodes }) => ({ id, label, nodes })),
  }
}

/** Valid story names for local study URLs. */
export const stories = new Map(['rr', 'foreman', 'billing'].map((name, i) => [name, project(name, fences[i][1])]))
