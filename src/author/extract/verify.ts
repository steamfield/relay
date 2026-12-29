/** Checks the proposed document against the original before any edits reach the caller. */
import { failure, success, type Authored, type Edge, type Result, type Span } from '../../contract.js'
import { isWritten } from '../../links.js'
import { compileDocument, type Document } from '../../markdown/index.js'
import { spelledPath } from '../../paths.js'
import type { ParsedView } from '../../source/index.js'
import { errorsInRun } from '../edits.js'
import { meaningOf, type Spelling } from '../meaning.js'
import type { Extraction } from './index.js'
import { inMarkdown, type Plan } from './plan.js'

const unchanged: Spelling = { id: (_, id) => id, path: (path) => path }

function conflict(what: string, range: Span) {
  return failure('E_CONFLICT', 'Relay can’t move these parts without changing something else.',
    'Check ' + what + ' or choose different parts.', { range })
}

function colors(paint?: Authored) {
  return JSON.stringify([paint?.fill?.color, paint?.line?.color, paint?.text?.color, paint?.swatch?.name])
}

function parts(plan: Plan, parent: ParsedView, inside: ParsedView) {
  const { moved, id, label, group, frame } = plan
  const holder = parent.nodes.find((node) => node.id === id)
  if (!holder?.inside || holder.label !== label || holder.group !== (group ?? null))
    return conflict(id, plan.parent.range)
  const neighbors = new Set(plan.crossing.map(({ from, to }) => moved.has(from) ? to : from))
  const frameEnd = frame && plan.links.some(({ original }) => original.from === frame || original.to === frame)
  for (const node of plan.parent.nodes) {
    const view = moved.has(node.id) ? inside : parent
    const copy = view.nodes.find((item) => item.id === node.id)
    const group = view === parent || (node.group && moved.has(node.group) && node.group !== frame)
      ? node.group : null
    if (!copy || copy.label !== node.label || copy.shape !== node.shape || copy.kind !== node.kind ||
      copy.href !== node.href || copy.group !== group || copy.outside !== node.outside ||
      colors(view.styles?.parts.get(node.id)) !== colors(plan.parent.styles?.parts.get(node.id)))
      return conflict(node.id, node.range)
  }
  for (const name of neighbors)
    if (!inside.nodes.some((node) => node.id === name && node.outside))
      return conflict(name, plan.parent.range)
  const expected = plan.parent.nodes.length + 1 + neighbors.size + (frameEnd ? 1 : 0)
  if (parent.nodes.length + inside.nodes.length !== expected) return conflict(id, plan.parent.range)
}

function groups(plan: Plan, parent: ParsedView, inside: ParsedView) {
  for (const group of plan.parent.groups) {
    if (group.id === plan.frame) continue
    const view = plan.moved.has(group.id) ? inside : parent
    const copy = view.groups.find(({ id }) => id === group.id)
    const around = group.parent && plan.moved.has(group.parent) && group.parent !== plan.frame
    const enclosing = view === parent || around ? group.parent : undefined
    if (!copy || copy.label !== group.label || copy.parent !== enclosing)
      return conflict(group.id, group.range)
  }
  if (parent.groups.length + inside.groups.length !== plan.parent.groups.length - (plan.frame ? 1 : 0))
    return conflict(plan.id, plan.parent.range)
}

/** Automatic emphasis and ordinal IDs can change when the graph splits. Authored marks cannot. */
function linkKey(view: ParsedView, edge: Edge, { from, to }: Pick<Edge, 'from' | 'to'> = edge) {
  return JSON.stringify([from, to, edge.label, edge.ends, edge.style, edge.weight, edge.length,
    isWritten(edge.id) ? edge.id : '', colors(view.styles?.links.get(edge.id))])
}

function links(plan: Plan, parent: ParsedView, inside: ParsedView) {
  const remaining = (view: ParsedView) => [
    ...view.edges.map((edge) => linkKey(view, edge)),
    ...(view.spacers ?? []).map(({ from, to, length }) => JSON.stringify([from, to, length])),
  ]
  const outside = remaining(parent)
  const within = remaining(inside)
  const take = (list: string[], key: string) => {
    const i = list.indexOf(key)
    if (i < 0) return false
    list.splice(i, 1)
    return true
  }
  for (const { edge, original, spacer, crossing, merged } of plan.links) {
    const { from, to } = original
    const key = (ends = { from, to }) => edge ? linkKey(plan.parent, edge, ends)
      : JSON.stringify([ends.from, ends.to, spacer!.length])
    const fromInside = plan.moved.has(from)
    const toInside = plan.moved.has(to)
    const missingInside = (fromInside || toInside) && !take(within, key())
    const missingOutside = (!fromInside || !toInside) && !merged && !take(outside, key(crossing?.now))
    if (missingInside || missingOutside)
      return conflict(from + ' to ' + to, edge?.range ?? inMarkdown(plan.block, original.linkRange))
  }
  if (outside.length || within.length) return conflict('the links to ' + plan.id, plan.parent.range)
}

function otherViews(document: Document, after: Document, plan: Plan) {
  if (document.roots.length !== after.roots.length) return conflict(plan.id, plan.parent.range)
  for (const [index, run] of document.roots.entries()) {
    const views = after.roots[index].views
    const expected = run.views.length + (run.views.includes(plan.parent) ? 1 : 0)
    for (const view of run.views) {
      if (view === plan.parent) continue
      const copy = views.find(({ path }) => path === view.path)
      if (!copy) return conflict(spelledPath(view.path), view.pathRange ?? view.range)
      if (meaningOf(view, unchanged) === meaningOf(copy, unchanged)) continue
      const changed = view.nodes.find((node) =>
        copy.nodes.find(({ id }) => id === node.id)?.outside !== node.outside)
      if (changed) return conflict(changed.id + ' in ' + spelledPath(view.path), changed.range)
      return conflict(spelledPath(view.path), view.pathRange ?? view.range)
    }
    if (views.length !== expected) return conflict(spelledPath(run.path), run.views[0].range)
  }
}

/** Returns the edit only if both drawings account for the original and other views still mean the same. */
export function verifyMove(document: Document, plan: Plan, edit: Extraction): Result<Extraction> {
  const compiled = compileDocument(edit.markdown, { host: document.host, mode: document.mode })
  if (!compiled.ok) return compiled
  const after = compiled.value
  const index = document.roots.findIndex(({ views }) => views.includes(plan.parent))
  const run = after.roots[index]
  const parent = run?.views.find(({ path }) => path === plan.path)
  const inside = run?.views.find(({ path }) => path === edit.view)
  if (!parent || !inside || errorsInRun(after, run).length || parent.direction !== plan.parent.direction ||
    inside.direction !== plan.parent.direction)
    return conflict(plan.id, plan.parent.pathRange ?? plan.parent.range)
  return parts(plan, parent, inside) ?? groups(plan, parent, inside) ?? links(plan, parent, inside) ??
    otherViews(document, after, plan) ?? success(edit)
}
