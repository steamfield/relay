/** Translate a choice in the drawing into one replacement in the source editor. */
import { addInside, extractParts, relabelPart } from '@steamfield/relay/author'
import { partId } from '../../../dist/author/edits.js'
import { changedSpan, normalize } from './source.mjs'

/** Find the parsed view by fence as well as path, since two systems can have the same name. */
export function partsOf(doc, current) {
  const start = current.view.fence.start
  const root = doc.roots.findIndex((run) => run.views.some((item) => item.fence.start === start))
  const view = doc.roots[root]?.views.find((item) => item.path === current.scene.path)
  if (!view || view.picture || view.plan) return
  const choices = [...view.nodes, ...view.groups].filter((item) =>
    !item.generated && !item.mark && !item.attached && !item.region && item.shape !== 'note')
  if (!choices.length) return
  const blockIndex = doc.blocks.findIndex((block) => block.range.start === start)
  return { doc, root, view, choices, blockIndex }
}

/** Says what happened to the links, which a person can't see in the smaller drawing. */
function summary({ parts, crossing, merged }) {
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
  const joined = merged.reduce((sum, { count }) => sum + count, 0)
  return 'Moved ' + count(parts.length, 'part') + '. ' +
    (crossing.length ? count(crossing.length, 'link') + ' to the rest now ' + (crossing.length === 1 ? 'goes' : 'go') + ' through the new part.' : 'No links to the rest.') +
    (joined ? ' ' + joined + ' that looked the same are drawn as ' + merged.length + '.' : '')
}

/** Apply the selected tool to the revision that supplied the parts. */
export function editParts({ doc, root, view }, { action, id, label, type, parts }) {
  const part = { root, view: view.path, id }
  if (action === 'rename') return relabelPart(doc, part, label)
  if (action === 'add') return addInside(doc, part, { type })
  const into = { id: partId(view, label), label }
  const moved = extractParts(doc, { root, view: view.path, parts, into })
  return moved.ok ? { ...moved, landing: { id: into.id, message: summary(moved.value) } } : moved
}

/** A bare graph borrows its fence from Playground until a second diagram needs it. */
export function replacement({ source, prefix, raw }, { markdown, view, select }) {
  const suffix = source.length - prefix.length - raw.length
  const before = normalize(raw)
  const after = normalize(view ? markdown : markdown.slice(prefix.length, markdown.length - suffix))
  if (before === after) return
  const offset = (at) => normalize(markdown.slice(0, at)).length
  const selection = select && [offset(select.start), offset(select.end)]
  return { ...changedSpan(before, after), selection }
}
