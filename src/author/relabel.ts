/** Changes the name a part shows, in every view that writes it the same way. */
import { failure, success, type Result } from '../contract.js'
import { compileDocument, type Document, type Root } from '../markdown/index.js'
import { original } from '../markdown/same.mjs'
import type { ParsedView } from '../source/index.js'
import { applyEdits, errorsIn, errorsInRun, type Edit, type Edited } from './edits.js'
import { meaningOf, type Spelling } from './meaning.js'
import { displayedName, labelEdit } from './relabel-text.js'
import type { PartName } from './mentions.js'

type Item = ParsedView['nodes'][number] | ParsedView['groups'][number]
const unchanged: Spelling = { id: (_, id) => id, path: (path) => path }

function copies(run: Root, view: ParsedView, target: Item) {
  const scope = { views: new Map(run.views.map((candidate) => [candidate.path, candidate])) }
  const home = original(scope, view, target).path
  const selected = new Set<Item>()
  for (const candidate of run.views) {
    for (const item of [...candidate.nodes, ...candidate.groups]) {
      if (item.label === target.label && original(scope, candidate, item).path === home)
        selected.add(item)
    }
  }
  return selected
}

function matches(markdown: string, before: ParsedView, after: ParsedView, selected: Set<Item>, label: string) {
  const expected = <T extends Item>(item: T) => {
    if (!selected.has(item)) return item
    const inherits = 'outside' in item && (item.outside || item.self) && !item.labelRange
    const name = displayedName(markdown, before, item, label)
    return { ...item, label: name, labelRange: inherits ? undefined : item.labelRange ?? item.range }
  }
  const nodes = before.nodes.map(expected)
  const groups = before.groups.map(expected)
  // meaningOf ignores inherited names and IDs used as labels.
  return nodes.every((node, i) => node.label === after.nodes[i]?.label) &&
    meaningOf({ ...before, nodes, groups }, unchanged) === meaningOf(after, unchanged)
}

function rewrite(document: Document, part: PartName, selected: Set<Item>, label: string): Result<Edited> {
  const run = document.roots[part.root]
  const edits: Edit[] = []
  for (const view of run.views) {
    for (const item of [...view.nodes, ...view.groups]) {
      if (!selected.has(item)) continue
      if ('outside' in item && (item.outside || item.self) && !item.labelRange) continue
      if (view.range.start !== view.fence.start || view.fence.column !== 1 ||
          item.labelRange?.start === view.fence.start)
        return failure('E_UNSUPPORTED', 'This name has no separate source line.',
          'Edit the name directly in the Markdown.', { range: item.range })
      edits.push(labelEdit(document.markdown, view, item, label))
    }
  }
  edits.sort((a, b) => a.range.start - b.range.start)
  const markdown = applyEdits(document.markdown, edits)
  const compiled = compileDocument(markdown, { host: document.host, mode: document.mode })
  if (!compiled.ok) return compiled
  const next = compiled.value.roots[part.root]
  const range = edits[0]?.range ?? run.views[0].fence
  const [problem] = errorsIn(compiled.value, {
    range: {
      ...run.views[0].fence,
      end: run.views.at(-1)!.fence.end + markdown.length - document.markdown.length,
    },
  })
  if (problem) return failure(problem.code, problem.message, problem.repair, { range })
  if (next?.views.length !== run.views.length ||
      run.views.some((view, i) => !matches(document.markdown, view, next.views[i], selected, label)))
    return failure('E_CONFLICT', 'This edit would change more than the name.',
      'Edit the name directly in the Markdown.', { range })
  return success({ markdown, edits })
}

/** Changes a part’s displayed name and its matching copies, keeping IDs and links intact. */
export function relabelPart(document: Document, part: PartName, label: string): Result<Edited> {
  if (typeof part?.id !== 'string' || typeof part.view !== 'string')
    return failure('E_INPUT', 'Expected the name of a part.', 'Pass a run index, a view path and an ID.')
  const run = document.roots[part.root]
  const view = run?.views.find(({ path }) => path === part.view)
  const target = view && [...view.nodes, ...view.groups].find(({ id }) => id === part.id)
  if (!view || !target)
    return failure('E_REFERENCE', `There is no part ${part.id} in ${part.view}.`, 'Choose a part or a named group.', {
      range: view?.fence ?? run?.views[0].fence,
    })
  if (view.picture || view.plan || target.generated ||
      ('nodes' in target ? target.region : target.mark || target.attached || target.shape === 'note'))
    return failure('E_REFERENCE', `${part.id} in ${part.view} can’t take a name.`, 'Choose a part or a named group.', {
      range: target.range,
    })
  const errors = errorsInRun(document, run)
  if (errors.length) return { ok: false, diagnostics: errors }
  if (typeof label !== 'string' || !label.trim() || !label.isWellFormed() || /[\r\0]/.test(label))
    return failure('E_INPUT', 'A part needs a name.', 'Write a name in plain text.', { range: target.range })
  if (target.label === label || target.label === displayedName(document.markdown, view, target, label))
    return success({ markdown: document.markdown, edits: [] })
  return rewrite(document, part, copies(run, view, target), label)
}
