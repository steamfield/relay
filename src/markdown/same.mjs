/** Resolve %%@same: a part of this view that already lives in an earlier view of its run. */
import { issue } from '../source/diagnostic.mjs'

const parentOf = (path) => path.slice(0, path.lastIndexOf('.'))

/** Follow a boundary or borrowed copy back to the view where the part is local. */
function original(run, view, node) {
  if (!node.outside) return { path: view.path + '.' + node.id, node }
  const path = node.same ?? parentOf(view.path) + '.' + node.id
  const home = run.views.get(parentOf(path))
  const id = path.slice(path.lastIndexOf('.') + 1)
  return original(
    run,
    home,
    home.nodes.find((candidate) => candidate.id === id),
  )
}

function unavailableView(run, view, path, range) {
  const reference = (message, repair, related) => ({
    problem: issue('E_REFERENCE', message, repair, range, related),
  })
  const failed = run.failed.get(path)
  if (failed)
    return reference('View ' + path + ' is unavailable.', 'Repair that diagram first.', failed.range)
  const declared = run.declared.get(path)
  if (!declared)
    return reference(
      'There is no view ' + path + ' in this set of diagrams.',
      'Use the path of an earlier view, then the ID of a part in it.',
    )
  return reference(
    path === view.path ? path + ' is this view.' : 'View ' + path + ' comes later.',
    'Point to a part of an earlier view.',
    declared.pathRange,
  )
}

/** Find the part a path names, or the one problem that stops it from being borrowed. */
function lookUp(run, view, target, range) {
  const path = parentOf(target)
  const id = target.slice(path.length + 1)
  const home = run.views.get(path)
  if (!home) return unavailableView(run, view, path, range)
  const reference = (message, repair, related) => ({
    problem: issue('E_REFERENCE', message, repair, range, related),
  })
  const node = home.nodes.find((candidate) => candidate.id === id)
  if (!node) {
    const group = home.groups.find((candidate) => candidate.id === id)
    return group
      ? reference(target + ' is a group.', 'Choose a part instead of a group.', group.range)
      : reference(
          'The part ' + id + ' is missing from ' + home.title + '.',
          'Use one of: ' + home.nodes.map((candidate) => candidate.id).join(', ') + '.',
        )
  }
  if (node.outside) {
    const source = original(run, home, node)
    return reference(target + ' belongs to another view.', 'Use ' + source.path + '.', source.node.range)
  }
  return { node }
}

/** The path of each part from elsewhere that this view already draws, as a neighbor of the opened part. */
function drawnNeighbors(run, view, neighbors) {
  const parent = run.views.get(parentOf(view.path))
  const drawn = view.nodes.filter((node) => neighbors.has(node.id))
  return new Map(drawn.map((node) => [original(run, parent, neighbors.get(node.id)).path, node]))
}

/**
 * Mark every borrowed part of a view with the path of its original.
 * Stops at the first command that can't be resolved, and returns it as `problem`.
 */
export function borrow(run, view, neighbors) {
  const warnings = []
  const drawn = drawnNeighbors(run, view, neighbors)
  for (const { name, args, argumentRanges } of view.actions) {
    if (name !== 'same') continue
    const [id, target] = args
    const range = argumentRanges[1]
    const neighbor = neighbors.get(id)
    if (neighbor)
      return {
        problem: issue(
          'E_CONFLICT',
          'The ID ' + id + ' already means ' + neighbor.label + ', a neighbor of the opened part.',
          'Remove this command, or use another ID for a different part.',
          range,
          neighbor.range,
        ),
      }
    const { node: source, problem } = lookUp(run, view, target, range)
    if (problem) return { problem }
    const node = view.nodes.find((candidate) => candidate.id === id)
    const twin = drawn.get(target)
    if (twin || target === view.path)
      return {
        problem: issue(
          'E_CONFLICT',
          twin
            ? 'This view already draws ' + target + ' as ' + twin.id + '.'
            : 'This view is the inside of ' + target + '.',
          twin
            ? 'Use ' + twin.id + ' for both, or another part.'
            : 'Choose a part outside the one this view opens.',
          range,
          (twin ?? source).range,
        ),
      }
    drawn.set(target, node)
    node.same = target
    if (node.labelRange && node.label !== source.label)
      warnings.push({
        ...issue(
          'W_SAME',
          'This part is called ' + source.label + ' in its own view.',
          'Use the same name, or remove %%@same if it is a different part.',
          node.range,
          source.range,
        ),
        severity: 'warning',
      })
  }
  return { warnings }
}
