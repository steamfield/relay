/** Resolve connected interiors within one continuous run of sibling fences. */
import { oneLine } from '../contract.js'
import { neighborsOf, partsWithin } from '../groups.js'
import { contentsOf, shareParts } from '../parts.js'
import { join, lastId, segment, spelledPath } from '../paths.js'
import { issue } from '../source/diagnostic.mjs'
import { childDeclaration } from '../source/selection.mjs'
import { recaptioned } from '../story/sequence.js'
import { borrow } from './same.mjs'

/** Why a generated ID cannot be used in a view path or a rename. */
export function generatedNameProblem(view) {
  if (view.type === 'gantt')
    return { message: 'A section has no ID.', repair: 'Put the diagram inside one of its tasks.' }
  if (view.type === 'class')
    return { message: 'This namespace has no declaration of its own.', repair: 'Give it a namespace block.' }
  return view.type === 'sequence'
    ? { message: 'This box has no unique name.', repair: 'Give the box its own name.' }
    : { message: 'Mermaid chose this group’s ID.', repair: 'Give it an ID with subgraph id[Title].' }
}

/** Identify the parts already drawn by the parent before resolving explicit references. */
function inheritedParts(parent, target, view) {
  const inherited = new Map()
  if (!shareParts(parent.type ?? 'flowchart', view.type ?? 'flowchart')) return inherited
  const outside = neighborsOf(parent, target.id)
  const self = new Set(view.type === 'sequence' ? [target.id, ...partsWithin(parent.groups, target.id)] : [])
  for (const item of [...parent.nodes, ...parent.groups]) {
    if (parent.type === 'class' && item.shape === 'round') continue
    if (outside.has(item.id) || self.has(item.id)) inherited.set(item.id, item)
  }
  // A choice can share its ID with a neighbor, and is still this view's own.
  for (const node of view.nodes)
    if (node.mark || node.attached || (view.type === 'class' && node.shape !== 'square'))
      inherited.delete(node.id)
  for (const node of view.nodes) {
    if (self.has(node.id)) node.self = true
    else node.outside = inherited.has(node.id)
  }
  return inherited
}

/** Any path that goes on after a picture's own is refused, whatever it names. */
const insidePicture = (picture, range) => ({
  problem: issue(
    'E_REFERENCE', 'Nothing opens inside a picture.', 'Use the path of a part in another diagram.',
    range, picture.nodes[0].range,
  ),
})

function resolve(run, view) {
  const parts = view.pathSegments
  let path = segment(parts[0].id)
  let parent
  for (let i = 0; i < parts.length - 1; i++) {
    if (i) path = join(path, parts[i].id)
    if (parent?.picture) return insidePicture(parent, parts[i].range)
    const failed = run?.failed.get(path)
    parent = run?.views.get(path)
    if (!parent) {
      return {
        problem: issue(
          'E_REFERENCE',
          failed
            ? 'Parent view ' + spelledPath(path) + ' is unavailable.'
            : 'Missing parent view ' + spelledPath(path) + '.',
          failed
            ? 'Repair the parent diagram first.'
            : 'Place the child directly after its parent in the same run.',
          parts[i].range,
          failed?.range,
        ),
      }
    }
  }
  return destination(parent, parts.at(-1))
}

function destination(parent, { id, range }) {
  if (parent.picture) return insidePicture(parent, range)
  const target = [...parent.nodes, ...parent.groups].find((item) => item.id === id)
  const missing = (message, repair) => ({
    problem: issue('E_REFERENCE', message, repair, range, target?.range),
  })
  if (!target || target.outside)
    return missing(
      target ? 'Cannot open a boundary part.' : 'This part is missing from ' + parent.title + '.',
      'Choose an internal node or group in the parent.',
    )
  if (parent.type === 'class' && target.shape === 'round')
    return missing('This end of a link can’t hold a diagram.', 'Open a class or namespace.')
  if (target.mark || target.region)
    return missing('Only a state can hold another diagram.', 'Open a state in ' + parent.title + '.')
  if (parent.plan && target.shape && target.generated)
    return missing('This task has no ID.', 'Give the task an ID before its start date.')
  if (target.generated) {
    const { message, repair } = generatedNameProblem(parent)
    return missing(message, repair)
  }
  if (target.self)
    return missing(
      'This participant already belongs to the view above.',
      'Open a new participant in this sequence.',
    )
  if (target.shape === 'note') {
    const message = 'A note isn’t a part of the system, so nothing is inside it.'
    return { problem: issue('E_CONFLICT', message, 'Open another part.', range, target.range) }
  }
  return { parent, target }
}

/** A part written as only an ID keeps the name readers saw in the parent, in captions made from it too. */
function nameFromParent(view, inherited) {
  for (const node of view.nodes) {
    const original = (node.outside || node.self) && inherited.get(node.id)
    if (original && !node.labelRange) node.label = original.label
  }
  if (view.story?.automatic) view.story = recaptioned(view.story, view)
}

function warnAboutLabels(view, inherited, report) {
  for (const node of view.nodes) {
    const original = node.outside && inherited.get(node.id)
    if (original && node.labelRange && node.label !== original.label) {
      const warning = issue(
        'W_BOUNDARY',
        'This ID refers to ' + oneLine(original.label) + ' in the parent.',
        'Keep the ID for the same part or choose another ID for a new internal part.',
        node.range,
        original.range,
      )
      report({ ...warning, severity: 'warning' })
    }
  }
}

function duplicate(run, view) {
  const prior = run?.views.get(view.path) ?? run?.failed.get(view.path)
  if (!prior) return
  return issue(
    'E_CONFLICT',
    'Duplicate destination ' + spelledPath(view.path) + '.',
    'Keep one interior per part.',
    view.pathRange,
    prior.pathRange,
  )
}

function attach(run, view, report, enclosing) {
  const conflict = duplicate(run, view)
  if (conflict) return report(conflict)
  function unavailable(problem) {
    const declaration = { path: view.path, pathRange: view.pathRange }
    run?.failed.set(view.path, { ...declaration, range: problem.range })
    return report({ ...problem, ...declaration })
  }
  if (run?.views.size >= 50) {
    const message = 'A connected set of diagrams can hold up to 50 views.'
    return unavailable(issue('E_LIMIT', message, 'Start a new set with its own root diagram.', view.pathRange))
  }
  const { parent, target, problem } = enclosing
    ? destination(enclosing, { id: lastId(view.path), range: view.pathRange })
    : resolve(run, view)
  if (problem) return unavailable(problem)
  const inherited = inheritedParts(parent, target, view)
  const borrowed = borrow(run, view, inherited)
  if (borrowed.problem) return unavailable(borrowed.problem)
  borrowed.warnings.forEach(report)
  nameFromParent(view, inherited)
  warnAboutLabels(view, inherited, report)
  const contents = contentsOf(view)
  if (!contents.count) {
    const sequence = contents.type === 'sequence'
    const message = sequence
      ? 'This sequence has no messages.'
      : 'Only outside neighbors and notes appear in this view.'
    const repair = sequence ? 'Add a message between participants.' : 'Add a part with its own ID.'
    return unavailable(issue('E_REFERENCE', message, repair, view.pathRange))
  }
  target.inside = contents
  view.title = oneLine(target.label)
  run.views.set(view.path, view)
  run.root.views.push(view)
}

/** Give unnamed runs a free address. Standalone figures keep their published path but take a number. */
function nameRoots(records) {
  const views = records.map(({ selection }) => selection?.view).filter((v) => v && !v.path.includes('.'))
  const taken = new Set(views.filter((v) => v.pathRange).map((v) => v.path))
  let number = 0
  for (const { selection } of records) {
    const view = selection?.view
    if (!view || view.pathRange) continue
    let path
    do {
      number++
      path = number === 1 ? 'diagram' : 'diagram-' + number
    } while (taken.has(path))
    if (selection.children.length) {
      view.path = path
      view.title ||= 'Overview'
    }
  }
}

/** A body follows its parent like an adjacent fence, but its ID is already a mention in the parent. */
function interiors({ view, children = [] }) {
  return children.flatMap((selection) => {
    const path = join(view.path, selection.id)
    const declaration = { path, pathRange: selection.pathRange }
    if (selection.view) selection.view.path = path
    return [{ block: { adjacent: true }, selection, declaration, enclosing: view }, ...interiors(selection)]
  })
}

/** Every view the run starting at a root declares, so a reference can tell a later view from a missing one. */
function declarations(records, root) {
  const declared = new Map()
  for (const { block, selection, declaration } of records.slice(root + 1)) {
    if (!block.adjacent || !selection) break
    const view = selection.view ?? declaration ?? childDeclaration(block)
    if (!view?.path.includes('.')) break
    if (!declared.has(view.path)) declared.set(view.path, view)
  }
  return declared
}

/** Assemble only usable interiors. An invalid graph can still identify a failed branch. */
export function group(fences, revision, report, direct) {
  nameRoots(fences)
  const records = fences.flatMap((entry) => [entry, ...interiors(entry.selection ?? {})])
  const roots = []
  let run
  for (const [i, { block, selection, declaration, enclosing }] of records.entries()) {
    if (enclosing && run?.views.get(enclosing.path) !== enclosing) continue
    if (!block.adjacent) run = null
    if (!selection) {
      run = null
      continue
    }
    const { problem, view } = selection
    if (problem) {
      const child = declaration ?? childDeclaration(block)
      report({ ...problem, ...child })
      if (child && run) run.failed.set(child.path, { ...child, range: problem.range })
      else run = null
      continue
    }
    if (enclosing) view.warnings.forEach(report)
    if (view.path.includes('.') && !direct) {
      attach(run, view, report, enclosing)
      continue
    }
    const root = { id: revision + '-' + block.range.start, path: view.path, views: [view] }
    roots.push(root)
    run = view.pathRange || selection.children.length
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
