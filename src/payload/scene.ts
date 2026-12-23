/** Validate every target that a later player will resolve inside one figure. */
import type { Diagram, Edge } from '../contract.js'
import { linkBetween } from '../links.js'
import { check, id, lines, list, nullable, oneOf, optional, path, record, text, unique, type Rule } from './check.js'
import { checkGeometry, geometry } from './geometry.js'
import { palette } from './palette.js'
import { sequenceRule } from './sequence.js'
import { checkStory, story, focus, transcript } from './story.js'
import { flag, graph, inside, link } from './views.js'

const node = record({
  id,
  label: lines(80),
  shape: oneOf('square', 'round', 'diamond', 'cylinder', 'stacked', 'note'),
  group: nullable(id),
  kind: oneOf('service', 'gateway', 'client', 'worker', 'queue', 'external', 'host', 'person'),
  subtitle: text(40, true),
  rows: list(id, 6),
  outside: flag,
  inside,
  status: flag,
  owners: list(id, 23),
  details: list(text(40), 160),
})
const end = oneOf('none', 'arrow', 'open', 'circle', 'cross', 'half-top', 'half-bottom')
const bothEnds = record({ from: end, to: end })
/** The usual ends are left out, so there is one way to publish them. */
const ends: Rule<Edge['ends']> = (input, at) => {
  if (input === undefined) return undefined
  const read = bothEnds(input, at)
  check(read.from !== 'none' || read.to !== 'arrow', at)
  return read
}
const edge = link({
  from: id,
  to: id,
  label: lines(80, true, 5),
  ends,
  style: oneOf('solid', 'dotted'),
  weight: oneOf('normal', 'thick'),
  heavy: flag,
})
const group = record({ id, label: text(80), nodes: list(id, 24, 1), inside })
const schema = record({
  version: oneOf(1),
  metrics: oneOf('system-1'),
  palette: optional(palette),
  type: optional(oneOf('sequence')),
  sequence: optional(sequenceRule),
  accessible: optional(record({ title: optional(text(80)), description: optional(text(300)) })),
  path,
  title: text(80, true),
  summary: text(300, true),
  direction: oneOf('LR', 'RL', 'TB', 'BT'),
  nodes: list(node, 24, 1),
  edges: list(edge, 40),
  groups: list(group, 6),
  story,
  layouts: record({ wide: geometry, compact: geometry }),
  focus,
  transcript,
})

/** Only the validated copies reach the renderer. The caller retains its own input. */
export const sceneRule: Rule<Diagram> = (input, at) => {
  const view = schema(input, at)
  graph(view, at)
  const parts = new Map(view.nodes.map((n) => [n.id, n]))
  for (const [i, part] of view.nodes.entries()) {
    const here = '$.nodes[' + i + ']'
    check((view.groups.find((g) => g.nodes.includes(part.id))?.id ?? null) === part.group, here + '.group')
    check(!part.outside || !part.inside, here + '.inside')
    unique(part.details, here + '.details')
    unique(part.rows, here + '.rows')
    unique(part.owners, here + '.owners')
    for (const id of [...part.rows, ...part.owners])
      check(id !== part.id && linkBetween(view.edges, part.id, id), here, 'Expected a direct neighbor.')
    for (const peer of part.rows) check(parts.get(peer)?.status, here + '.rows')
  }
  checkStory(view, parts)
  checkGeometry(view.layouts.wide, view, '$.layouts.wide')
  checkGeometry(view.layouts.compact, view, '$.layouts.compact')
  return view
}
