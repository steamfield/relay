/** Resolve %%@same: a part of this view that already lives in an earlier view of its run. */
import { oneLine } from '../contract.js'
import { join, lastId, parentOf, spelledId, spelledPath } from '../paths.js'
import { issue } from '../source/diagnostic.mjs'

/** Follow a copy back to the view where the part is local. */
export function original(run, view, node) {
  if (!node.outside && !node.self) return { path: join(view.path, node.id), node }
  const path = node.same ?? join(parentOf(view.path), node.id)
  const home = run.views.get(parentOf(path))
  const id = lastId(path)
  return original(
    run,
    home,
    [...home.nodes, ...home.groups].find((candidate) => candidate.id === id),
  )
}

function unavailableView(run, view, path, range) {
  const reference = (message, repair, related) => ({
    problem: issue('E_REFERENCE', message, repair, range, related),
  })
  const name = spelledPath(path)
  const failed = run.failed.get(path)
  if (failed)
    return reference('View ' + name + ' is unavailable.', 'Repair that diagram first.', failed.range)
  const declared = run.declared.get(path)
  if (!declared)
    return reference(
      'There is no view ' + name + ' in this set of diagrams.',
      'Use the path of an earlier view, then the ID of a part in it.',
    )
  return reference(
    path === view.path ? name + ' is this view.' : 'View ' + name + ' comes later.',
    'Point to a part of an earlier view.',
    declared.pathRange,
  )
}

/** Find the part a path names, or the one problem that stops it from being borrowed. */
function lookUp(run, view, target, range) {
  const path = parentOf(target)
  const id = lastId(target)
  const home = run.views.get(path)
  if (!home) return unavailableView(run, view, path, range)
  const reference = (message, repair, related) => ({
    problem: issue('E_REFERENCE', message, repair, range, related),
  })
  if (home.picture)
    return reference('A picture isn’t a part of a system.', 'Borrow a part of the system.', home.nodes[0].range)
  const node = home.nodes.find((candidate) => candidate.id === id)
  if (!node) {
    const group = home.groups.find((candidate) => candidate.id === id)
    return group
      ? reference(spelledPath(target) + ' is a group.', 'Choose a part instead of a group.', group.range)
      : reference(
          'The part ' + spelledId(id) + ' is missing from ' + home.title + '.',
          'Use one of: ' + home.nodes.map((candidate) => spelledId(candidate.id)).join(', ') + '.',
        )
  }
  if (home.plan)
    return reference('A task isn’t a part of a system.', 'Borrow a part of the system it changes.', node.range)
  if (home.type === 'class' && node.shape !== 'square')
    return reference(spelledPath(target) + ' isn’t a class.', 'Point to a class instead.', node.range)
  if (node.mark || node.attached)
    return reference(spelledPath(target) + ' isn’t a state.', 'Point to a state or another part.', node.range)
  if (target === view.path)
    return {
      problem: issue(
        'E_CONFLICT',
        'This view is the inside of ' + spelledPath(target) + '.',
        'Choose a part outside the one this view opens.',
        range,
        node.range,
      ),
    }
  if (node.outside || node.self) {
    const source = original(run, home, node)
    return reference(
      spelledPath(target) + ' belongs to another view.',
      'Use ' + spelledPath(source.path) + '.',
      source.node.range,
    )
  }
  return { node }
}

/** The original path of each part this view already draws from its parent. */
function drawnParts(run, view, inherited) {
  const parent = run.views.get(parentOf(view.path))
  const drawn = view.nodes.filter((node) => inherited.has(node.id))
  return new Map(drawn.map((node) => [original(run, parent, inherited.get(node.id)).path, node]))
}

function alreadyDrawn(id, target, inherited, drawn, range) {
  const conflict = (message, repair, related) => issue('E_CONFLICT', message, repair, range, related)
  const existing = inherited.get(id)
  if (existing)
    return conflict(
      'The ID ' + spelledId(id) + ' already means ' + oneLine(existing.label) + ' in the parent.',
      'Remove this command, or use another ID for a different part.',
      existing.range,
    )
  const twin = drawn.get(target)
  if (twin)
    return conflict(
      'This view already draws ' + spelledPath(target) + ' as ' + spelledId(twin.id) + '.',
      'Use ' + spelledId(twin.id) + ' for both, or another part.',
      twin.range,
    )
}

/**
 * Mark every borrowed part of a view with the path of its original.
 * Stops at the first command that can't be resolved, and returns it as `problem`.
 */
export function borrow(run, view, inherited) {
  const warnings = []
  const drawn = drawnParts(run, view, inherited)
  for (const { name, args, argumentRanges } of view.actions) {
    if (name !== 'same') continue
    const [id, target] = args
    const range = argumentRanges[1]
    const { node: source, problem } = lookUp(run, view, target, range)
    if (problem) return { problem }
    const conflict = alreadyDrawn(id, target, inherited, drawn, range)
    if (conflict) return { problem: conflict }
    const node = view.nodes.find((candidate) => candidate.id === id)
    drawn.set(target, node)
    node.same = target
    node.outside = true
    if (!node.labelRange) node.label = source.label
    else if (node.label !== source.label)
      warnings.push({
        ...issue(
          'W_SAME',
          'This part is called ' + oneLine(source.label) + ' in its own view.',
          'Use the same name, or remove %%@same if it is a different part.',
          node.range,
          source.range,
        ),
        severity: 'warning',
      })
  }
  return { warnings }
}
