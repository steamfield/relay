/** Check the placement inventory before building any engine objects. */
import { partsWithin } from '../groups.js'
import type { Group, Inside, Plan, SequenceItem, View } from '../contract.js'
import {
  classLimits, erLimits, flowchartLimits, ganttLimits, groupLevels, longLabel, mostRows, pictureLimits, sequenceLimits,
  shortLabel, stateLimits, stateStoryLimits, stillGraph, storyGraph,
} from '../limits.js'
import { shapes } from '../outline.js'
import { checkPicture } from '../picture/input.js'
import { planLimit, readDay, startOfWeek } from '../plan-dates.js'
import { LayoutError } from './error.js'

function invalid(what: string): never {
  throw new LayoutError(
    'Invalid ' + what + ' for layout.',
    'Use a resolved Relay view and its measured state inventory.',
  )
}

function text(value: string, max: number) {
  return typeof value === 'string' && value.length <= 2 * max && [...value].length <= max
}

/** Text that can break into lines, none of them blank. */
function lines(value: string, max: number) {
  return text(value, max) && (!value.includes('\n') || value.split('\n').every((line) => line.trim()))
}

const ends = ['none', 'arrow', 'open', 'circle', 'cross']
const kinds = ['service', 'gateway', 'worker', 'queue', 'client', 'host', 'external']

/** How much each type can hold, and the ends and kinds of part it has. */
const flowchart = { ...stillGraph, lines: flowchartLimits.labelLines, ends, kinds }
const animated = { ...flowchart, ...storyGraph }
const sequence = {
  parts: sequenceLimits.parts,
  groups: sequenceLimits.groups,
  links: sequenceLimits.links,
  // A message has a row to itself, so it can break as often as its author likes.
  lines: longLabel,
  ends: [...ends, 'half-top', 'half-bottom'],
  kinds: [...kinds, 'person'],
}

/** A mark takes its shape from what it is. */
const markShapes = { start: 'circle', end: 'circle', choice: 'diamond', fork: 'square', join: 'square' }
/** Marks and notes are counted apart from the states. */
const stillStates = {
  ...flowchart,
  parts: stateLimits.states,
  marks: stateLimits.marks,
  links: stateLimits.links,
  groups: stateLimits.groups,
  subtitle: shortLabel,
  kinds: ['service'],
}
const animatedStates = {
  ...stillStates,
  parts: stateStoryLimits.states,
  marks: stateStoryLimits.marks,
  links: stateStoryLimits.links,
  groups: stateStoryLimits.groups,
}

/** What a table can hold, and the crow's feet at the ends of its links. */
const tables = {
  ...flowchart,
  parts: erLimits.parts,
  links: erLimits.links,
  groups: erLimits.groups,
  ends: ['none', 'one', 'maybe', 'any', 'some'],
  kinds: ['service'],
}
const classes = {
  ...tables,
  parts: classLimits.classes,
  marks: classLimits.marks,
  ends: ['none', 'open', 'triangle', 'diamond', 'hollow-diamond'],
}
/** A plan's tasks, and the links that say what they wait for. */
const plans = {
  ...flowchart,
  parts: ganttLimits.parts,
  links: ganttLimits.links,
  groups: ganttLimits.groups,
  kinds: ['service'],
}
/** The one part of a picture. What Relay draws in it is checked with the picture. */
const picture = {
  ...flowchart,
  parts: pictureLimits.parts,
  links: pictureLimits.links,
  groups: pictureLimits.groups,
  kinds: ['service'],
}
const mostMarkers = 8

/** The longest words at the end of a link. */
const longestWords = 40

/** An attached note has no links and belongs to one part or composite state. */
const isNote = (node: View['nodes'][number]) => node?.attached !== undefined

/** How much a view can hold, by its type and whether it plays. */
function limitsFor(view: View): typeof flowchart & { marks?: number; subtitle?: number } {
  if (view?.type === 'sequence') return sequence
  if (view?.type === 'state') return view.story ? animatedStates : stillStates
  if (view?.type === 'er') return tables
  if (view?.type === 'class') return classes
  if (view?.type === 'gantt') return plans
  if (view?.type === 'picture') return picture
  if (view?.type !== undefined) invalid('diagram type')
  return view?.story ? animated : flowchart
}

/**
 * An attached note holds nothing but its text, and is in the group of its class or state, or
 * directly in the composite state it belongs to.
 */
function validateNote(view: View, note: View['nodes'][number]) {
  if (note.attached === undefined) return
  const { attached, shape, subtitle, inside, status, rows, owners, group } = note
  if ((view.type !== 'state' && view.type !== 'class') || shape !== 'note') invalid('note')
  if (subtitle || inside || status || rows.length || owners.length) invalid('note')
  const state = view.nodes.find(({ id }) => id === attached)
  if (view.type === 'class' && state?.shape !== 'square') invalid('note')
  const composite = view.groups.find(({ id }) => id === attached)
  const isPlaced = state
    ? !state.mark && !isNote(state) && state.group === group
    : composite && !composite.region && group === attached
  if (!isPlaced || view.edges.some(({ from, to }) => from === note.id || to === note.id)) invalid('note')
}

/** A composite state holds its regions and its notes, and nothing beside them. */
function validateRegions({ type, groups, nodes }: View) {
  for (const { id, parent, region } of groups) {
    if (region && (type !== 'state' || parent === undefined)) invalid('region')
    const inner = groups.filter((group) => group.parent === id)
    const regions = inner.filter((group) => group.region)
    if (!regions.length) continue
    const places = regions.map((group) => group.region!.index).sort((a, b) => a - b)
    if (places.some((place, i) => place !== i + 1) || regions.length < inner.length) invalid('region')
    if (regions.some((group) => group.region!.count !== regions.length)) invalid('region')
    if (nodes.some((node) => node.group === id && !isNote(node))) invalid('region')
  }
}

/** Only a state diagram has marks, and a mark holds nothing. */
function validateMark(view: View, { mark, shape, subtitle, inside, status, rows, owners }: View['nodes'][number]) {
  if (mark === undefined) return
  if (view.type !== 'state' || markShapes[mark] !== shape) invalid('mark')
  if (subtitle || inside || status || rows.length || owners.length) invalid('mark')
}

/** Fields come before methods and share the same row limit. */
function validateFields({ type }: View, { sections, shape, status, owners, rows, details }: View['nodes'][number]) {
  if (type === 'er' && shape !== 'square') invalid('table')
  if (type === 'class' && !['square', 'round', 'note'].includes(shape)) invalid('class')
  if ((type === 'class' || type === 'er') && (status || owners.length || rows.length || details.length))
    invalid('table')
  if (sections === undefined) return
  if ((type !== 'er' && type !== 'class') || shape !== 'square' || !Array.isArray(sections) ||
    !sections.length || sections.length > 2) invalid('table')
  let remaining = mostRows
  for (const [i, section] of sections.entries()) {
    const methods = type === 'class' && i === sections.length - 1 && section?.kind === 'methods'
    if (!methods && (i !== 0 || section?.kind !== 'fields')) invalid('table')
    const fields = section.rows
    if (!Array.isArray(fields) || !fields.length || fields.length > remaining) invalid('table')
    remaining -= fields.length
    for (const field of fields)
      if (!text(field?.name, 80) || !field.name.trim() || !text(field.type ?? '', 80) || (field.keys?.length ?? 0) > 3)
        invalid('field')
  }
}

/** Class multiplicities are independent of the mark at either end. */
function validateEndWords({ type }: View, { ends, endWords }: View['edges'][number]) {
  if (type !== 'er' && type !== 'class') {
    if (endWords !== undefined) invalid('edge')
    return
  }
  if (!ends) invalid('edge')
  for (const side of ['from', 'to'] as const) {
    const words = endWords?.[side]
    if (type === 'er' && (ends[side] !== 'none') !== (words !== undefined)) invalid('edge')
    if (words !== undefined && (!text(words, longestWords) || !words.trim())) invalid('edge')
  }
}

function id(value: string) {
  return typeof value === 'string' && !!value && value.isWellFormed() && !/\p{Cc}/u.test(value)
}

/** Blocks and grounds can hold each other this deep. The reader allows four blocks. */
const deepest = 8

/** A sequence names every message once, and nothing else has a sequence. */
function validateSequence(view: View) {
  if (view.type !== 'sequence' && view.sequence === undefined) return
  if (view.type !== 'sequence' || !Array.isArray(view.sequence?.items)) invalid('sequence')
  const links = new Set(view.edges.map((edge) => edge.id))
  function walk(items: SequenceItem[], depth: number) {
    if (!Array.isArray(items) || depth > deepest) invalid('sequence')
    for (const item of items) {
      if (!item) invalid('message')
      if (item.type === 'ground') walk(item.items, depth + 1)
      else if (item.type === 'block') for (const branch of item.branches) walk(branch.items, depth + 1)
      else if (item.type === 'message' && (!links.delete(item.key) || !text(item.number ?? '', 40)))
        invalid('message')
    }
  }
  walk(view.sequence.items, 0)
  if (links.size) invalid('message')
}

/** Whether a task starts and ends on dates that exist, in the spelling its plan uses. */
function hasDates({ from, to, milestone }: Plan['tasks'][number], times = false) {
  const areDates = [from, to].every((day) => readDay(day) !== undefined && day.includes('T') === times)
  return areDates && (milestone ? from === to : from < to || (times && from === to))
}

/** Only a Gantt chart has a plan, with one dated task for each part and no groups in groups. */
function validatePlan({ type, plan, nodes, groups }: View) {
  if ((type === 'gantt') !== (plan !== undefined)) invalid('plan')
  if (!plan) return
  if (!Array.isArray(plan.tasks) || plan.tasks.length !== nodes.length) invalid('plan')
  for (const [i, node] of nodes.entries()) {
    const task = plan.tasks[i]
    if (task?.id !== node.id || !hasDates(task, plan.times)) invalid('task')
    if (node.shape !== 'square' || node.status || node.rows.length || node.owners.length) invalid('task')
  }
  if (groups.some(({ parent }) => parent !== undefined)) invalid('group')
  const { markers = [], off = [] } = plan
  if (markers.length > mostMarkers) invalid('markers')
  for (const { label, at } of markers)
    if (!text(label, 80) || !label.trim() || !hasDates({ id: '', from: at, to: at, milestone: true }, plan.times))
      invalid('marker')
  const dates = markers.map(({ at }) => readDay(at)!)
  const first = Math.min(...dates, ...plan.tasks.map(({ from }) => readDay(from)!))
  const last = Math.max(...dates, ...plan.tasks.map(({ to }) => readDay(to)!))
  if (last > planLimit(first) || (!plan.times && new Date(startOfWeek(first, plan.week)).getUTCFullYear() < 0))
    invalid('plan dates')
  if (!off.every(({ from, to }) => from < to && hasDates({ id: '', from, to }, plan.times))) invalid('days off')
}

/**
 * Mermaid reads settings out of the text it draws, so a picture someone made or changed by hand is checked as
 * strictly as one from a page.
 */
function validatePicture({ type, picture, nodes }: View) {
  if ((type === 'picture') !== (picture !== undefined)) invalid('picture')
  if (!picture) return
  if (nodes[0].id !== 'picture' || nodes[0].inside) invalid('picture')
  checkPicture(picture)
}

/** @throws {LayoutError} If no drawing is made for a column of this width. */
export function validateWidth(width: number) {
  if (Number.isInteger(width) && width >= 288 && width <= 1120) return
  throw new LayoutError(
    'The article width is outside the supported range.',
    'Use a whole number from 288 to 1120 pixels.',
  )
}

/** What a part opens has a type and at least one thing in it. */
const opens = (inside: Inside | null) =>
  inside === null || (inside && Number.isInteger(inside.count) && inside.count > 0 && inside.count <= 100)

const longestNote = 200

/** Every group is in one that exists, not inside itself, and has a part at some level. */
function validateLevels(groups: Group[]) {
  const byId = new Map(groups.map((group) => [group.id, group]))
  for (const group of groups) {
    let level = 1
    for (let next = group; next.parent !== undefined; level++) {
      const around = byId.get(next.parent)
      if (!around || level === groupLevels) invalid('group')
      next = around
    }
    if (!partsWithin(groups, group.id).length) invalid('group')
  }
}

/** @throws {LayoutError} If the graph is malformed or exceeds the renderer bounds. */
export function validateGraph(view: View) {
  const allowed = limitsFor(view)
  const extra = (node: View['nodes'][number]) => view.type === 'class'
    ? node?.shape !== 'square'
    : node?.mark || isNote(node)
  if (
    !view ||
    !Array.isArray(view.nodes) ||
    !view.nodes.length ||
    view.nodes.filter((node) => !extra(node)).length > allowed.parts ||
    view.nodes.filter(extra).length > (allowed.marks ?? view.nodes.length) ||
    !Array.isArray(view.groups) ||
    view.groups.length > allowed.groups ||
    !Array.isArray(view.edges) ||
    view.edges.length > allowed.links ||
    !['LR', 'RL', 'TB', 'BT'].includes(view.direction)
  )
    invalid('graph')
  const nameLimit = view.type === undefined ? longLabel : shortLabel
  const ids = new Set(view.nodes.map((node) => node?.id))
  if (ids.size !== view.nodes.length) invalid('node IDs')
  for (const n of view.nodes) {
    if (
      !n ||
      !id(n.id) ||
      !lines(n.label, isNote(n) || (view.type === 'class' && n.shape === 'note') ? longestNote : nameLimit) ||
      !n.label.trim() ||
      !text(n.subtitle, allowed.subtitle ?? 40) ||
      !shapes.includes(n.shape) ||
      !allowed.kinds.includes(n.kind) ||
      typeof n.status !== 'boolean' ||
      typeof n.outside !== 'boolean' ||
      !opens(n.inside) ||
      !Array.isArray(n.rows) ||
      n.rows.length > 6 ||
      !n.rows.every((key) => ids.has(key)) ||
      !Array.isArray(n.owners) ||
      n.owners.length > 24 ||
      !n.owners.every((key) => ids.has(key)) ||
      !Array.isArray(n.details) ||
      n.details.length > 160 ||
      !n.details.every((detail) => text(detail, 40))
    )
      invalid('part')
    validateMark(view, n)
    validateFields(view, n)
  }
  const groups = new Set<string>()
  const members = new Set<string>()
  const directions = ['LR', 'RL', 'TB', 'BT']
  for (const group of view.groups) {
    if (
      !group ||
      !id(group.id) ||
      ids.has(group.id) ||
      groups.has(group.id) ||
      !text(group.label, 80) ||
      (!group.label.trim() && view.type !== 'sequence') ||
      !Array.isArray(group.nodes) ||
      group.nodes.length > ids.size ||
      (view.type === 'sequence' && group.parent !== undefined) ||
      (group.direction !== undefined && !directions.includes(group.direction))
    )
      invalid('group')
    groups.add(group.id)
    for (const member of group.nodes) {
      if (!ids.has(member) || members.has(member)) invalid('group membership')
      members.add(member)
    }
  }
  for (const n of view.nodes) {
    const parent = view.groups.find((group) => group.nodes.includes(n.id))
    if ((parent?.id ?? null) !== n.group) invalid('group membership')
  }
  validateLevels(view.groups)
  // A message goes from one participant to another, and never to a box around them.
  const ends = view.type === 'sequence' || view.type === 'class' ? new Set(ids) : new Set([...ids, ...groups])
  if (view.type === 'class') {
    if (!view.nodes.some((node) => node.shape === 'square')) invalid('class')
    for (const node of view.nodes) if (node.shape === 'note') ends.delete(node.id)
  }
  if (view.spacers !== undefined) {
    if (view.type === 'sequence' || !Array.isArray(view.spacers) || view.spacers.length > allowed.links)
      invalid('spacers')
    for (const spacer of view.spacers)
      if (!spacer || !ends.has(spacer.from) || !ends.has(spacer.to) || ![1, 2, 3].includes(spacer.length))
        invalid('spacer')
  }
  const links = new Set<string>()
  for (const edge of view.edges) {
    if (
      !edge ||
      (edge.length !== undefined && (view.type === 'sequence' || ![2, 3].includes(edge.length))) ||
      !text(edge.id, 32768) ||
      !edge.id.trim() ||
      !edge.id.isWellFormed() ||
      /\p{Cc}/u.test(edge.id) ||
      !ends.has(edge.from) ||
      !ends.has(edge.to) ||
      (edge.from === edge.to && groups.has(edge.from) && view.type !== 'state') ||
      !['solid', 'dotted'].includes(edge.style) ||
      !['normal', 'thick'].includes(edge.weight) ||
      typeof edge.heavy !== 'boolean' ||
      !lines(edge.label, view.type === 'sequence' ? longLabel : shortLabel) ||
      edge.label.split('\n').length > allowed.lines ||
      (edge.ends && (!allowed.ends.includes(edge.ends.from) || !allowed.ends.includes(edge.ends.to)))
    )
      invalid('edge')
    validateEndWords(view, edge)
    links.add(edge.id)
  }
  if (links.size !== view.edges.length) invalid('duplicate edge')
  validateSequence(view)
  validatePlan(view)
  validatePicture(view)
  validateRegions(view)
  for (const node of view.nodes) validateNote(view, node)
}
