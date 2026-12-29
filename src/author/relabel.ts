/** Changes the name a part shows, in every view that writes it the same way. */
import { failure, success, type Result, type Span } from '../contract.js'
import { compileDocument, type Document, type Root } from '../markdown/index.js'
import { original } from '../markdown/same.mjs'
import type { ParsedView } from '../source/index.js'
import { applyEdits, errorsIn, errorsInRun, type Edit, type Edited } from './edits.js'
import { meaningOf, type Spelling } from './meaning.js'
import type { PartName } from './mentions.js'

type Item = ParsedView['nodes'][number] | ParsedView['groups'][number]
const unchanged: Spelling = { id: (_, id) => id, path: (path) => path }

function written(label: string) {
  return label.replace(/["#&<>\\`]/g, (character) => '#' + character.charCodeAt(0) + ';')
    .replaceAll('\n', '<br/>')
}

function after(range: Span): Span {
  const column = range.column + range.end - range.start
  return { start: range.end, end: range.end, line: range.line, column, endColumn: column }
}

function change(markdown: string, view: ParsedView, item: Item, label: string): Edit {
  const { range, labelRange } = item
  const text = written(label)
  if (labelRange && labelRange.start !== range.start) {
    const quoted = markdown[labelRange.start - 1] === '"' || markdown[labelRange.start - 1] === '`'
    return { range: labelRange, text: view.type || quoted ? text : '"' + text + '"' }
  }
  const before = markdown.slice(markdown.lastIndexOf('\n', range.start - 1) + 1, range.start)
  const eol = markdown.includes('\r\n') ? '\r\n' : '\n'
  if (view.type === 'sequence' && /\b(participant|actor)\s+$/.test(before))
    return { range: after(range), text: ' as ' + text }
  if (view.type === 'state' && /\bstate\s+$/.test(before))
    return { range, text: '"' + text + '" as ' + item.id }
  if (view.type === 'state' || view.type === 'sequence' || (view.type === 'class' && !/\bclass\s+$/.test(before))) {
    const id = markdown.slice(range.start, range.end)
    const declaration = view.type === 'sequence' ? 'participant ' + id + ' as ' + text
      : view.type === 'class' ? 'class ' + id + '["' + text + '"]'
      : id + ' : ' + text
    // Declaring the receiver before the sender would swap their columns.
    if (before.trim()) {
      const rest = markdown.slice(range.end).match(/^[^\r\n]*/)![0]
      return { range: after({ ...range, end: range.end + rest.length }), text: eol + declaration }
    }
    const start = range.start - before.length
    return { range: { start, end: start, line: range.line, column: 1 }, text: declaration + eol }
  }
  return { range: after(range), text: '["' + text + '"]' }
}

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

function matches(before: ParsedView, after: ParsedView, selected: Set<Item>, label: string) {
  const expected = <T extends Item>(item: T) => {
    if (!selected.has(item)) return item
    const inherits = 'outside' in item && (item.outside || item.self) && !item.labelRange
    return { ...item, label, labelRange: inherits ? undefined : item.labelRange ?? item.range }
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
      edits.push(change(document.markdown, view, item, label))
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
      run.views.some((view, i) => !matches(view, next.views[i], selected, label)))
    return failure('E_CONFLICT', 'This edit would change more than the name.',
      'Edit the name directly in the Markdown.', { range })
  return success({ markdown, edits })
}

/** Changes a part’s displayed name and its matching copies, keeping IDs and links intact. */
export function relabelPart(document: Document, part: PartName, label: string): Result<Edited> {
  const run = document.roots[part?.root]
  const view = run?.views.find(({ path }) => path === part.view)
  const target = view && [...view.nodes, ...view.groups].find(({ id }) => id === part.id)
  if (!view || !target || view.picture || view.plan || target.generated ||
      ('nodes' in target ? target.region : target.mark || target.attached || target.shape === 'note'))
    return failure('E_REFERENCE', 'There is no part to name here.', 'Choose a part or a named group.', {
      range: target?.range ?? view?.fence ?? run?.views[0].fence,
    })
  const errors = errorsInRun(document, run)
  if (errors.length) return { ok: false, diagnostics: errors }
  if (typeof label !== 'string' || !label.trim() || !label.isWellFormed() || /[\r\0]/.test(label))
    return failure('E_INPUT', 'A part needs a name.', 'Write a name in plain text.', { range: target.range })
  if (target.label === label) return success({ markdown: document.markdown, edits: [] })
  return rewrite(document, part, copies(run, view, target), label)
}
