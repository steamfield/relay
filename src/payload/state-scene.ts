/** The checks only a state diagram needs. A page that plays flowcharts doesn't load them. */
import type { Group, Mark, Part } from '../contract.js'
import { markNames, regionLabel } from '../state-words.js'
import { stateAccount } from '../story/state-account.js'
import { check, id, lines, list, number, oneOf, optional, record, type Rule } from './check.js'
import { geometryFields } from './geometry.js'
import { stateLimits, stateStoryLimits } from '../limits.js'
import { accessible, groupFields, nodeFields, sceneFields, type SceneType } from './scene.js'
import { checkStateStory } from './state-story.js'

const shapes: Record<Mark, Part['shape']> = {
  start: 'circle',
  end: 'circle',
  choice: 'diamond',
  fork: 'square',
  join: 'square',
}

const node = record({
  ...nodeFields,
  label: lines(200),
  attached: optional(id),
  mark: optional(oneOf('start', 'end', 'choice', 'fork', 'join')),
  subtitle: lines(80, true),
  status: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
})

const statePart: Rule<Part> = (input, at) => {
  const part = node(input, at)
  const note = part.shape === 'note'
  check(note === !!part.attached && !(note && part.mark), at)
  if (!note) {
    check([...part.label].length <= 80, at + '.label')
    check(part.shape === (part.mark ? shapes[part.mark] : 'round'), at + '.shape')
  }
  if (part.mark || note) check(!part.subtitle && !part.href && !part.inside && !part.outside, at)
  if (part.mark) check(part.label === markNames[part.mark], at + '.label')
  return part
}

function stateRule(limits: typeof stateLimits) {
  const group = record({
    ...groupFields(limits),
    region: optional(record({ index: number(1, limits.groups), count: number(2, limits.groups) })),
  })
  return record({
    ...sceneFields(limits, record(geometryFields(limits)), 'state', statePart),
    type: oneOf('state'),
    groups: list(group, limits.groups),
    accessible,
  })
}

const still = stateRule(stateLimits)
const animated = stateRule(stateStoryLimits)

function checkMembership(groups: Group[], nodes: Part[]) {
  for (const [i, { parent, region, inside, label }] of groups.entries()) {
    if (!region) continue
    const at = '$.groups[' + i + ']'
    check(parent && !groups.find((g) => g.id === parent)?.region && !inside, at)
    const siblings = groups.filter((g) => g.region && g.parent === parent)
    check(region.count === siblings.length && region.index <= region.count, at + '.region')
    check(siblings.filter((g) => g.region!.index === region.index).length === 1, at + '.region')
    check(label === regionLabel(region), at + '.label')
  }
  const split = new Set(groups.filter((g) => g.region).map((g) => g.parent))
  for (const [i, g] of groups.entries()) check(g.region || !split.has(g.parent), '$.groups[' + i + '].parent')
  for (const [i, { group, attached }] of nodes.entries()) {
    const at = '$.nodes[' + i + '].group'
    // Beside its regions a composite state holds only its own notes.
    check(!group || !split.has(group) || attached === group, at)
    if (!attached) continue
    const state = nodes.find((n) => n.id === attached)
    // The note of a composite state is in it.
    check(group === (state ? state.group : attached), at)
  }
}

/** Checks a state diagram, its regions, notes, marks and any story it carries. */
export const stateScene: SceneType = {
  rule(input, at) {
    if (Object.getOwnPropertyDescriptor(input, 'story')?.value !== null) return animated(input, at)
    const view = still(input, at)
    check(view.story === null, at + '.story')
    return view
  },
  account: stateAccount,
  checkStory: checkStateStory,
  check({ nodes, groups, edges }) {
    checkMembership(groups, nodes)
    const targets = new Set([
      ...nodes.filter((n) => !n.mark && !n.attached).map((n) => n.id),
      ...groups.filter((g) => !g.region).map((g) => g.id),
    ])
    for (const [i, node] of nodes.entries())
      if (node.attached) check(targets.has(node.attached), '$.nodes[' + i + '].attached')
    for (const node of nodes) if (node.mark) targets.add(node.id)
    const marks = new Map(nodes.map(({ id, mark }) => [id, mark]))
    for (const [i, { from, to, ends }] of edges.entries()) {
      check(targets.has(from) && targets.has(to), '$.edges')
      check(marks.get(from) !== 'end' && marks.get(to) !== 'start' && !ends, '$.edges[' + i + ']')
    }
  },
}
