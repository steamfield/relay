/** Translate a choice in the drawing into one replacement in the source editor. */
import { addInside, extractParts, relabelPart } from '@steamfield/relay/author'
import { applyEdits, freeName } from '../../../dist/author/edits.js'
import { isKeyword } from '../../../dist/source/names.mjs'
import { refusal } from '../../../dist/source/mermaid/ids.js'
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

function newId(view, label) {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part'
  const taken = new Set([...view.nodes, ...view.groups].map((item) => item.id))
  if (isKeyword(base, 'node') || refusal(base)) taken.add(base)
  return freeName(base, taken)
}

// Keep a plain bracketed word plain. The author tool quotes even a single word.
function rename(doc, part, label) {
  const edit = relabelPart(doc, part, label)
  if (!edit.ok || !/^[a-zA-Z0-9]+$/.test(label)) return edit
  const edits = edit.value.edits.map(({ text, range }) => {
    const bracketed = doc.markdown[range.start - 1] === '[' && doc.markdown[range.end] === ']'
    return { range, text: bracketed && text === '"' + label + '"' ? label : text }
  })
  return { ok: true, value: { edits, markdown: applyEdits(doc.markdown, edits) } }
}

/** Apply the selected tool to the revision that supplied the parts. */
export function editParts({ doc, root, view }, { action, id, label, type, parts }) {
  const part = { root, view: view.path, id }
  if (action === 'rename') return rename(doc, part, label)
  if (action === 'add') return addInside(doc, part, { type })
  const into = { id: newId(view, label), label }
  return extractParts(doc, { root, view: view.path, parts, into })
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
