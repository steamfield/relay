/** Resolve connected interiors within one continuous run of sibling fences. */
import { issue } from '../source/diagnostic.mjs'
import { childDeclaration } from '../source/selection.mjs'
import { borrow } from './same.mjs'

function segment(view, index) {
  const parts = view.path.split('.')
  const offset = parts.slice(0, index).reduce((n, name) => n + name.length + 1, 0)
  const { start, line, column } = view.pathRange
  const length = parts[index].length
  return {
    start: start + offset,
    end: start + offset + length,
    line,
    column: column + offset,
    endColumn: column + offset + length,
  }
}

function neighbors(view, destination) {
  const members = new Set(destination.nodes ?? [destination.id])
  const outside = new Set()
  for (const { from, to } of view.edges) {
    if (members.has(from) && !members.has(to)) outside.add(to)
    if (members.has(to) && !members.has(from)) outside.add(from)
  }
  return new Map(view.nodes.filter((node) => outside.has(node.id)).map((node) => [node.id, node]))
}

function resolve(run, view) {
  const parts = view.path.split('.')
  let parent
  for (let i = 0; i < parts.length - 1; i++) {
    const path = parts.slice(0, i + 1).join('.')
    const failed = run?.failed.get(path)
    parent = run?.views.get(path)
    if (!parent) {
      return {
        problem: issue(
          'E_REFERENCE',
          failed ? 'Parent view ' + path + ' is unavailable.' : 'Missing parent view ' + path + '.',
          failed
            ? 'Repair the parent diagram first.'
            : 'Place the child directly after its parent in the same run.',
          segment(view, i),
          failed?.range,
        ),
      }
    }
  }
  const target = [...parent.nodes, ...parent.groups].find((item) => item.id === parts.at(-1))
  if (!target || target.outside) {
    return {
      problem: issue(
        'E_REFERENCE',
        target ? 'Cannot open a boundary part.' : 'This part is missing from ' + parent.title + '.',
        'Choose an internal node or group in the parent.',
        segment(view, parts.length - 1),
        target?.range,
      ),
    }
  }
  return { parent, target }
}

function attach(run, view, report) {
  const prior = run?.views.get(view.path) ?? run?.failed.get(view.path)
  if (prior)
    return report(
      issue(
        'E_CONFLICT',
        'Duplicate destination ' + view.path + '.',
        'Keep one interior per part.',
        view.pathRange,
        prior.pathRange,
      ),
    )
  function unavailable(problem) {
    const declaration = { path: view.path, pathRange: view.pathRange }
    run?.failed.set(view.path, { ...declaration, range: problem.range })
    return report({ ...problem, ...declaration })
  }
  const { parent, target, problem } = resolve(run, view)
  if (problem) return unavailable(problem)
  const external = neighbors(parent, target)
  const borrowed = borrow(run, view, external)
  if (borrowed.problem) return unavailable(borrowed.problem)
  borrowed.warnings.forEach(report)
  for (const node of view.nodes) {
    node.outside = external.has(node.id) || node.same !== undefined
    const original = external.get(node.id)
    if (original && node.labelRange && node.label !== original.label) {
      const warning = issue(
        'W_BOUNDARY',
        'This ID refers to ' + original.label + ' in the parent.',
        'Keep the ID for the same part or choose another ID for a new internal part.',
        node.range,
        original.range,
      )
      report({ ...warning, severity: 'warning' })
    }
  }
  target.inside = view.nodes.filter((n) => !n.outside).length
  if (!target.inside)
    return unavailable(
      issue(
        'E_REFERENCE',
        'Only outside neighbors appear in this view.',
        'Add an internal node with its own ID.',
        view.pathRange,
      ),
    )
  view.title = target.label
  run.views.set(view.path, view)
  run.root.views.push(view)
}

/** Every view the run starting at a root declares, so a reference can tell a later view from a missing one. */
function declarations(records, root) {
  const declared = new Map()
  for (const { block, selection } of records.slice(root + 1)) {
    if (!block.adjacent || !selection) break
    const view = selection.view ?? childDeclaration(block)
    if (!view?.path.includes('.')) break
    if (!declared.has(view.path)) declared.set(view.path, view)
  }
  return declared
}

/** Assemble only usable interiors. An invalid graph can still identify a failed branch. */
export function group(records, revision, report, direct) {
  const roots = []
  let run
  for (const [i, { block, selection }] of records.entries()) {
    if (!block.adjacent) run = null
    if (!selection) {
      run = null
      continue
    }
    const { problem, view } = selection
    if (problem) {
      const child = childDeclaration(block)
      report({ ...problem, ...child })
      if (child && run) run.failed.set(child.path, { ...child, range: problem.range })
      else run = null
      continue
    }
    if (view.path.includes('.') && !direct) {
      attach(run, view, report)
      continue
    }
    const root = { id: revision + '-' + block.range.start, path: view.path, views: [view] }
    roots.push(root)
    run = view.pathRange
      ? {
          root,
          views: new Map([[view.path, view]]),
          failed: new Map(),
          declared: declarations(records, i),
        }
      : null
  }
  return roots
}
