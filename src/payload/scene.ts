/** Validate every target that a later player will resolve inside one figure. */
import { isSafeAddress } from '../address.js'
import type { Diagram, Edge, Geometry, Part, Result } from '../contract.js'
import { linkBetween } from '../links.js'
import { parentOf } from '../paths.js'
import {
  byType,
  check,
  id,
  lines,
  list,
  nullable,
  oneOf,
  optional,
  path,
  record,
  text,
  unique,
  type Rule,
} from './check.js'
import { checkGeometry, geometryFields } from './geometry.js'
import { flowchartLimits, longLabel, shortLabel, storyGraph, type Limits } from '../limits.js'
import { look } from './look.js'
import { paint, palette } from './palette.js'
import { checkStory, storyFields } from './story.js'
import { flag, graph, inside, link, mark } from './views.js'
import { decode } from './wire.js'

/** Checks a web, mail or relative address before it can be drawn as a link. */
export const address: Rule<string> = (raw, at) => {
  const href = text(2048)(raw, at)
  check(isSafeAddress(href), at)
  return href
}

/** Fields shared by parts in all diagrams. */
export const nodeFields = {
  paint: optional(paint),
  href: optional(address),
  id,
  label: lines(shortLabel),
  shape: oneOf(
    'square',
    'round',
    'diamond',
    'cylinder',
    'stacked',
    'note',
    'pill',
    'circle',
    'ring',
    'hexagon',
    'pipe',
    'slanted',
    'document',
    'framed',
  ),
  group: nullable(id),
  kind: oneOf('service', 'gateway', 'client', 'worker', 'queue', 'external', 'host', 'person'),
  subtitle: text(40, true),
  rows: list(id, 6),
  outside: flag,
  self: mark,
  inside,
  status: flag,
  owners: list(id, 23),
  details: list(text(40), 160),
}
const flowPart = record({ ...nodeFields, label: lines(longLabel) })
const end = oneOf('none', 'arrow', 'open', 'circle', 'cross', 'half-top', 'half-bottom')
const bothEnds = record({ from: end, to: end })
/** The usual ends are left out, so there is one way to publish them. */
const ends: Rule<Edge['ends']> = (input, at) => {
  if (input === undefined) return undefined
  const read = bothEnds(input, at)
  check(read.from !== 'none' || read.to !== 'arrow', at)
  return read
}
const edge = (limits: Limits) =>
  link({
    from: id,
    to: id,
    label: lines(limits.linkText, true, limits.labelLines),
    ends,
    style: oneOf('solid', 'dotted'),
    weight: oneOf('normal', 'thick'),
    heavy: flag,
    paint: optional(paint),
  })
const direction = oneOf('LR', 'RL', 'TB', 'BT')
/** Fields shared by groups and composite states. */
export const groupFields = (limits: Limits) => ({
  id,
  label: text(80, limits.unnamedGroups),
  nodes: list(id, limits.parts),
  ...(limits.nestedGroups && { parent: optional(id), direction: optional(direction) }),
  inside,
  paint: optional(paint),
})

/** The title and description written for screen readers. */
export const accessible = optional(record({ title: optional(text(80)), description: optional(text(300)) }))
/** What every type of diagram carries, inside the limits of one. */
export const sceneFields = (
  limits: Limits,
  geometry: Rule<Geometry>,
  type?: Diagram['type'],
  part: Rule<Part> = flowPart,
) => {
  const { story, focus, transcript } = storyFields(limits, type)
  return {
    version: oneOf(1),
    metrics: oneOf('system-1'),
    palette: optional(palette),
    look: optional(look),
    legend: optional(list(record({ label: text(60), paint }), 24, 1)),
    path,
    title: text(longLabel, true),
    summary: text(300, true),
    direction,
    nodes: list(part, limits.parts, 1),
    edges: list(edge(limits), limits.links),
    groups: list(record(groupFields(limits)), limits.groups),
    story,
    layouts: record({ wide: geometry, compact: geometry }),
    focus,
    transcript,
  }
}

/** How to check one type of diagram: its fields, then whatever they have to agree on. */
export interface SceneType {
  rule: Rule<Diagram>
  check?(view: Diagram): void
  /** What each step's transcript says, and which parts a phone shows. Left out when the usual one will do. */
  account?(view: Diagram): Pick<Diagram, 'focus' | 'transcript'>
  /** What a story of this type has to obey besides the rules for every story. */
  checkStory?(view: Diagram): void
}

const flowchartRule = (limits: Limits) => record({
  ...sceneFields(limits, record(geometryFields(limits))),
  accessible,
})
const still = flowchartRule(flowchartLimits)
const animated = flowchartRule({ ...flowchartLimits, ...storyGraph })

/** Only an explicit null story allows the larger arrays, including in both drawings. */
export const flowchartScene: SceneType = {
  rule(input, at) {
    // Choose the bounds before reading any array, without invoking a getter on the input.
    if (Object.getOwnPropertyDescriptor(input, 'story')?.value !== null) return animated(input, at)
    const view = still(input, at)
    check(view.story === null, at + '.story')
    return view
  },
}

/**
 * Checks a diagram of any of the given types. A page that plays only some types carries only their checks.
 * Only the validated copies reach the renderer. The caller retains its own input.
 */
export function sceneRule(types: Record<string, SceneType>): Rule<Diagram> {
  const rules = Object.entries(types).map(([name, { rule }]) => [name, rule])
  const schema = byType<Diagram>(Object.fromEntries(rules), 'flowchart')
  return (input, at) => {
    const view = schema(input, at)
    const type = types[view.type ?? 'flowchart']
    checkScene(view, at, type)
    type.check?.(view)
    if (view.story) type.checkStory?.(view)
    return view
  }
}

/** Reads one published diagram, bound to the metric profile of the host's existing static figure. */
export const sceneDecoder =
  (rule: Rule<Diagram>) =>
  (text: unknown, expectedMetrics: unknown = 'system-1'): Result<Diagram> =>
    decode((input, at) => {
      const scene = rule(input, at)
      check(scene.metrics === expectedMetrics, '$.metrics', 'Figure and scene metrics differ.')
      return scene
    }, text)

/** What holds for a diagram of any type. */
function checkScene(view: Diagram, at: string, { account }: SceneType) {
  graph(view, at)
  const parts = new Map(view.nodes.map((n) => [n.id, n]))
  for (const [i, part] of view.nodes.entries()) {
    const here = '$.nodes[' + i + ']'
    check((view.groups.find((g) => g.nodes.includes(part.id))?.id ?? null) === part.group, here + '.group')
    check(!part.outside || !part.inside, here + '.inside')
    check(
      !part.self || (view.type === 'sequence' && parentOf(view.path) && !part.outside && !part.inside),
      here + '.self',
    )
    unique(part.details, here + '.details')
    unique(part.rows, here + '.rows')
    unique(part.owners, here + '.owners')
    for (const id of [...part.rows, ...part.owners])
      check(parts.has(id) && id !== part.id && linkBetween(view.edges, part.id, id), here, 'Expected a direct neighbor.')
    for (const peer of part.rows) check(parts.get(peer)?.status, here + '.rows')
  }
  checkStory(view, parts, account)
  checkGeometry(view.layouts.wide, view, '$.layouts.wide')
  checkGeometry(view.layouts.compact, view, '$.layouts.compact')
}
