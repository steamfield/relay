/** Finds the parts of other diagrams that the tasks of a plan change, once every diagram has compiled. */
import { oneLine, type Changes, type Diagnostic, type Span } from '../contract.js'
import { groupsAround } from '../groups.js'
import { join, parentOf, readPath, segment, spelledId, spelledPath } from '../paths.js'
import { issue } from '../source/diagnostic.mjs'
import { closest } from '../source/letters.js'
import { outerSource } from '../source/mermaid/embeds.js'
import type { ParsedView, Requested } from '../source/parse.js'
import type { Block, Root } from './document.js'
import { original } from './same.mjs'

type Path = Requested['paths'][number]
type Part = ParsedView['nodes'][number] | ParsedView['groups'][number]
interface Target {
  root: Root
  path: string
  name: string
}

function problem(range: Span, message: string, repair: string, code = 'E_REFERENCE'): Diagnostic {
  return issue(code, message, repair, range, undefined)
}

/** Grouping knows about failed interiors, including those written inside a working fence. */
function failedViews(fences: Block[], diagnostics: Diagnostic[]) {
  const failed = new Set<string>()
  for (const { path, severity } of diagnostics) if (path && severity === 'error') failed.add(path)
  for (const { body, disposition } of fences) {
    if (disposition !== 'error') continue
    const declaration = /^[ \t]*%%@view[ \t]+((?:"(?:[^"\\\r\n]|\\.)*"|[^"\s])+)/m.exec(outerSource(body))
    const ids = declaration && readPath(declaration[1])
    if (ids) failed.add(ids.map(({ id }) => segment(id)).join('.'))
  }
  return failed
}

function kind(view: ParsedView, part: Part) {
  if ('shape' in part) {
    if (view.plan) return 'task'
    if (part.shape === 'note') return 'note'
    if (part.mark || (view.type === 'class' && part.shape === 'round')) return 'mark'
  } else if (part.region) return 'region'
}

function refused(range: Span, what: string) {
  return problem(range, 'A plan can’t change a ' + what + '.', 'Choose a part or a group.')
}

function missing(view: ParsedView, id: string, path: string, range: Span, after: string[] = []) {
  const names = [...view.nodes, ...view.groups]
    .filter((part) => !part.generated && !kind(view, part) &&
      !('shape' in part && (part.outside || part.self)))
    .sort((a, b) => a.range.start - b.range.start)
    .map((part) => part.id)
  // A path leaves out the groups around a part, so one that spells them means the last member it names.
  const member = after.findLast((next) => names.includes(next) && groupsAround(view.groups, next).includes(id))
  const near = member ? [member] : closest(id, names)
  const choices = (near.length ? near : names.slice(0, 3)).map((name) => spelledPath(join(view.path, name)))
  const last = choices.pop()
  const list = choices.length ? choices.join(', ') + ' or ' + last : last
  const repair = near.length ? 'Did you mean ' + list + '?'
    : list ? 'Use a part of ' + spelledPath(view.path) + ', such as ' + list + '.'
    : 'Choose a part or a group.'
  return problem(range, 'There is no ' + spelledPath(path) + ' in this document.', repair)
}

const partIn = (view: ParsedView, id: string) =>
  view.nodes.find((part) => part.id === id) ?? view.groups.find((part) => part.id === id)

const label = (part: Part) => oneLine(part.label) || part.id

/** A final ID names the part in its parent, even if the diagram inside that part failed. */
function targetIn(root: Root, path: string, { segments, range }: Path): Target | Diagnostic {
  let view = root.views[0]
  if (segments.length === 1)
    return view.plan ? refused(range, 'plan') : { root, path, name: view.title }
  const views = new Map(root.views.map((item) => [item.path, item]))
  for (let i = 1; i < segments.length - 1; i++) {
    const { id } = segments[i]
    const child = views.get(join(view.path, id))
    if (!child) return missing(view, id, path, range, segments.slice(i + 1).map(({ id }) => id))
    view = child
  }
  const { id } = segments.at(-1)!
  const part = partIn(view, id)
  if (!part) return missing(view, id, path, range)
  const what = kind(view, part)
  if (what) return refused(range, what)
  if (part.generated) return missing(view, id, path, range)
  if ('shape' in part && (part.outside || part.self)) {
    const home = original({ views }, view, part).path
    return problem(range, spelledPath(path) + ' belongs to ' + spelledPath(parentOf(home)) + '.',
      'Write ' + spelledPath(home) + '.')
  }
  return { root, path, name: label(part) }
}

function target(roots: Root[], failed: Set<string>, request: Path): Target | Diagnostic {
  const { segments, range } = request
  const id = segments[0].id
  const name = spelledId(id)
  const address = segment(id)
  const matches = roots.filter((root) => root.views[0].pathRange && root.path === address)
  if (matches.length > 1)
    return problem(range, 'Two diagrams are called ' + name + '.',
      'Give one of them another name in %%@view.', 'E_CONFLICT')
  const root = matches[0]
  if (!root && !failed.has(address)) {
    const title = id[0].toUpperCase() + id.slice(1)
    return problem(range, 'No diagram in this document is called ' + name + '.',
      'Add %%@view ' + name + ' ' + JSON.stringify(title) + ' to the diagram you mean.')
  }
  const path = segments.map(({ id }) => segment(id)).join('.')
  let broken = ''
  for (const view of failed) {
    if (view.length <= broken.length || root?.views.some((item) => item.path === view)) continue
    if (path.startsWith(view + '.') || (path === view && segments.length === 1)) broken = view
  }
  if (broken) return problem(range, spelledPath(broken) + ' has an error of its own.', 'Fix that first.')
  return targetIn(root, path, request)
}

const secondSystem = (range: Span) =>
  problem(range, 'One task can lead to one system.', 'Make this a task of its own.', 'E_CONFLICT')

/** Opens the deepest view containing all paths. Each immediate child gets one tag. */
function together(targets: Target[], paths: Path[]): Changes | Diagnostic {
  const { root } = targets[0]
  let view = root.views[0]
  for (const candidate of root.views) {
    if (candidate.path.length <= view.path.length) continue
    if (targets.every(({ path }) => path.startsWith(candidate.path + '.'))) view = candidate
  }
  const depth = view.path.split('.').length
  // Diagrams inside two tasks of one plan have only the plan in common.
  if (view.plan) {
    const other = paths.find(({ segments }) => segments[depth].id !== paths[0].segments[depth].id)!
    return secondSystem(other.range)
  }
  const parts: Changes['parts'] = []
  for (const { segments } of paths) {
    const id = segments[depth]?.id
    if (id && !parts.some((part) => part.id === id)) parts.push({ id, name: label(partIn(view, id)!) })
  }
  return {
    view: view.path, parts,
    ...(view.path !== root.path || !parts.length ? { place: view.title } : {}),
    paths: targets.map(({ path, name }) => ({ path, name })),
  }
}

function resolve(
  roots: Root[], failed: Set<string>, root: Root, view: ParsedView, { task, paths, range }: Requested,
): Diagnostic | undefined {
  if (!root.index)
    return problem(range, 'This plan has no name, so a reader couldn’t come back to it.',
      'Add %%@view plan under %%@relay 1.')
  if (roots.filter(({ path, views }) => path === root.path && views[0].pathRange).length > 1)
    return problem(range,
      'Two diagrams are called ' + spelledPath(root.path) + ', so a reader couldn’t come back to this one.',
      'Give one of them another name in %%@view.', 'E_CONFLICT')
  const index = view.nodes.findIndex((node) => node.id === task.id)
  const node = view.nodes[index]
  if (node.inside)
    return problem(range, 'This task already opens a diagram of its own.',
      'Remove %%@changes or the diagram at ' + spelledPath(join(view.path, task.id)) + '.', 'E_CONFLICT')
  if (node.href)
    return problem(range, 'This task already has a link of its own.',
      'Remove %%@changes or the click line.', 'E_CONFLICT')
  const targets: Target[] = []
  for (const path of paths) {
    const found = target(roots, failed, path)
    if ('code' in found) return found
    targets.push(found)
  }
  const other = targets.findIndex((item) => item.root !== targets[0].root)
  if (other >= 0)
    return secondSystem(paths[other].range)
  const changes = together(targets, paths)
  if ('code' in changes) return changes
  view.plan!.tasks[index].changes = changes
}

/**
 * Adds `changes` to the tasks that ask for it, or reports why a path leads nowhere.
 * @param roots - Changed in place, so this comes before the document is frozen.
 * @param fences - Every fence, so a diagram with an error of its own isn't called missing.
 * @param diagnostics - Earlier errors identify failed views within a fence.
 */
export function resolveChanges(
  roots: Root[], fences: Block[], report: (problem: Diagnostic) => void, diagnostics: Diagnostic[] = [],
): void {
  const failed = failedViews(fences, diagnostics)
  for (const root of roots)
    for (const view of root.views)
      for (const request of view.requested ?? []) {
        const error = resolve(roots, failed, root, view, request)
        if (error) report(error)
      }
}
