/** Writes a diagram inside a part, with a starter for an author to type over. */
import { failure, success, type Result, type Span } from '../contract.js'
import { compileDocument, type Block, type Document } from '../markdown/index.js'
import { neighborsOf, partsWithin } from '../groups.js'
import { shareParts } from '../parts.js'
import { join, spelledPath } from '../paths.js'
import { parse, type ParsedView } from '../source/index.js'
import { applyEdits, errorsIn, errorsInRun, type Edit, type Edited } from './edits.js'
import type { PartName } from './mentions.js'

/** What kind of diagram to put inside a part. */
export interface Inside {
  type: 'flowchart' | 'sequence' | 'state' | 'er' | 'class'
  /** The parts around it to draw, by ID. The ones it's linked to by default. Only for a flowchart or a sequence. */
  neighbors?: string[]
}
/** A document with a new view in it. */
export interface AddedView extends Edited {
  /** The path of the new view. */
  view: string
  /** The starter's words in the new Markdown, for an author to type over. */
  select: Span
}

function freeName(base: string, taken: Set<string>) {
  let name = base
  for (let n = 2; taken.has(name); n++) name = base + n
  return name
}

function neighborsFor(parent: ParsedView, id: string, { type, neighbors }: Inside): Result<string[]> {
  const range = parent.fence
  if (neighbors !== undefined && (!Array.isArray(neighbors) || neighbors.some((id) => typeof id !== 'string')))
    return failure('E_INPUT', 'Expected a list of neighbors.', 'Pass an array of IDs.', { range })
  if (!['flowchart', 'sequence'].includes(type) || !shareParts(parent.type ?? 'flowchart', type))
    return neighbors?.length
      ? failure('E_INPUT', 'These diagrams can’t share neighbors.', 'Leave out the neighbors.', { range })
      : success([])
  const linked = neighborsOf(parent, id)
  for (const name of neighbors ?? [])
    if (!linked.has(name))
      return failure('E_REFERENCE', `Neighbor ${name} has no link to ${id}.`, 'Choose a linked part.', { range })
  const chosen = neighbors ? new Set(neighbors) : linked
  return success([...parent.nodes, ...parent.groups]
    .filter((item) => chosen.has(item.id))
    .sort((a, b) => a.range.start - b.range.start)
    .map((item) => item.id))
}

function canSend(id: string) {
  const message = parse('sequenceDiagram\n' + id + '->>part: Hi')
  return message.ok && message.value.edges[0]?.from === id
}

function starter(type: Inside['type'], id: string, neighbors: string[]) {
  switch (type) {
    case 'flowchart':
      return { words: 'New part', lines: ['flowchart LR', ...neighbors, id + '[New part]'] }
    case 'sequence':
      return {
        words: 'What happens first?',
        lines: [
          'sequenceDiagram',
          ...neighbors.map((name) => 'participant ' + name),
          'participant ' + id + ' as New part',
          (neighbors.find(canSend) ?? id) + '->>' + id + ': What happens first?',
        ],
      }
    case 'state':
      return { words: 'New state', lines: ['stateDiagram-v2', id + ' : New state'] }
    case 'er':
      return { words: 'New table', lines: ['erDiagram', id + '["New table"]'] }
    case 'class':
      return { words: 'New class', lines: ['classDiagram', 'class ' + id + '["New class"]'] }
  }
}

function position(markdown: string, start: number): Span {
  const before = markdown.slice(0, start)
  const line = before.split(/\r\n?|\n/).length
  const column = start - Math.max(before.lastIndexOf('\n'), before.lastIndexOf('\r'))
  return { start, end: start, line, column }
}

function writeView(
  document: Document,
  parent: ParsedView,
  block: Block,
  id: string,
  type: Inside['type'],
  neighbors: string[],
): AddedView {
  const eol = block.mapping[0].eol
  const edits: Edit[] = []
  let path = parent.path
  if (!parent.pathRange) {
    const slug = parent.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    path = freeName(slug || 'system', new Set(document.roots.map((root) => root.path)))
    const marker = block.mapping.find((row) => /^[ \t]*%%@relay\s/.test(document.markdown.slice(row.start, row.end)))
    const first = parent.edges[0]?.range.line
    const before = parent.type === 'sequence' && block.mapping.find((row) => row.line === first - 1)
    const start = marker?.end ?? (before ? before.end : block.mapping.at(-1)!.end)
    const title = ' ' + JSON.stringify(parent.title || 'System')
    const text = (marker ? '' : eol + '%%@relay 1') + eol + '%%@view ' + path + title
    edits.push({ range: position(document.markdown, start), text })
  }
  const view = join(path, id)
  const taken = new Set([id, ...neighborsOf(parent, id), ...partsWithin(parent.groups, id)])
  const { lines, words } = starter(type, freeName('part', taken), neighbors)
  const settings = ['%%@relay 1', '%%@view ' + spelledPath(view)]
  if (type === 'sequence') lines.splice(1, 0, ...settings)
  const offset = ['', '', '```mermaid', ...lines].join(eol).lastIndexOf(words)
  if (type !== 'sequence') lines.push(...settings)
  const text = ['', '', '```mermaid', ...lines, '```'].join(eol)
  const start = block.range.end + (edits[0]?.text.length ?? 0) + offset
  edits.push({ range: position(document.markdown, block.range.end), text })
  const markdown = applyEdits(document.markdown, edits)
  const at = position(markdown, start)
  return { markdown, edits, view, select: { ...at, end: start + words.length, endColumn: at.column + words.length } }
}

/** Puts a new view inside a part that has none, right after the diagram the part is in. */
export function addInside(document: Document, part: PartName, inside: Inside): Result<AddedView> {
  if (typeof part?.id !== 'string' || typeof part.view !== 'string')
    return failure('E_INPUT', 'Expected the name of a part.', 'Pass a run index, a view path and an ID.')
  const run = document.roots[part.root]
  const parent = run?.views.find(({ path }) => path === part.view)
  const target = parent && [...parent.nodes, ...parent.groups].find(({ id }) => id === part.id)
  if (!parent || !target)
    return failure('E_REFERENCE', `There is no part ${part.id} in ${part.view}.`, 'Choose a part in the parent diagram.', {
      range: parent?.fence ?? run?.views[0].fence,
    })
  const range = target.range
  const errors = errorsInRun(document, run)
  if (errors.length) return { ok: false, diagnostics: errors }
  if (!['flowchart', 'sequence', 'state', 'er', 'class'].includes(inside?.type))
    return failure('E_INPUT', 'Unknown diagram type.', 'Use flowchart, sequence, state, er or class.', { range })
  if (target.inside)
    return failure('E_CONFLICT', 'This part already has a diagram.', 'Edit the diagram inside it.', { range })
  const block = document.blocks.find(({ range }) => range.start === parent.fence.start)!
  if (parent.picture || parent.plan || parent.range.start !== parent.fence.start ||
      !block.closed || !block.marker || block.range.column !== 1)
    return failure('E_UNSUPPORTED', 'This diagram can’t take a new fence here.',
      'Choose a separate diagram outside a quote or list, other than a picture or plan.', { range })
  const neighbors = neighborsFor(parent, part.id, inside)
  if (!neighbors.ok) return neighbors
  const added = writeView(document, parent, block, part.id, inside.type, neighbors.value)
  const compiled = compileDocument(added.markdown, { host: document.host, mode: document.mode })
  if (!compiled.ok) return compiled
  const after = compiled.value
  const index = document.blocks.indexOf(block)
  const problem = after.blocks.slice(index, index + 2).flatMap((item) => errorsIn(after, item))[0]
  if (problem) return failure(problem.code, problem.message, problem.repair, { range })
  const views = after.roots[part.root]?.views
  const child = views?.find(({ path }) => path === added.view)
  if (!child || views.length !== run.views.length + 1 || child.nodes.length !== neighbors.value.length + 1 ||
      neighbors.value.some((id) => !child.nodes.some((node) => node.id === id && node.outside)))
    return failure('E_CONFLICT', 'The new diagram lost its connection.', 'Check the parent and neighbor IDs.', { range })
  return success(added)
}
