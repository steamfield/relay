/** Checks the selection and follows each original connector to its place in the two views. */
import type { FlowEdge, FlowStatementNode } from '@mermaid-js/diagram-flowchart/language'
import { failure, success, type Result, type Span } from '../../contract.js'
import { groupsAround, partsWithin } from '../../groups.js'
import { longLabel } from '../../limits.js'
import type { Block, Document, Root } from '../../markdown/index.js'
import { join, spelledPath } from '../../paths.js'
import type { ParsedView } from '../../source/index.js'
import { statementsIn, targetsOf } from '../../source/mermaid/clicks.js'
import { refusal } from '../../source/mermaid/ids.js'
import { codeOf, parseGraph, type Range, type Tree } from '../../source/mermaid/parse.js'
import { isKeyword } from '../../source/names.mjs'
import { errorsInRun } from '../edits.js'
import { mentionsIn } from '../mentions.js'
import type { Extraction, Moving } from './index.js'

type Crossing = Extraction['crossing'][number]
interface Link {
  original: FlowEdge
  connector: string
  edge?: ParsedView['edges'][number]
  spacer?: NonNullable<ParsedView['spacers']>[number]
  crossing?: Crossing
  merged?: boolean
}

/** All positions in the tree refer to the normalized body. Diagnostics and edits use the Markdown. */
export interface Plan {
  parent: ParsedView
  block: Block
  statements: FlowStatementNode[]
  moved: Set<string>
  frame?: string
  group?: string
  id: string
  label: string
  path: string
  links: Link[]
  crossing: Extraction['crossing']
  merged: Extraction['merged']
}

/** Maps a parser range back to the original lines, including Windows line endings. */
export function inMarkdown(block: Block, { start, end }: Range): Span {
  const row = block.mapping.findLast((line) => line.offset <= start)!
  const last = block.mapping.findLast((line) => line.offset <= end)!
  const column = start - row.offset + 1
  return { start: row.start + column - 1, end: last.start + end - last.offset, line: row.line, column }
}

function requestProblem(moving: Moving) {
  if (!moving || !Number.isInteger(moving.root) || typeof moving.view !== 'string' ||
    !Array.isArray(moving.parts) || !moving.parts.length || moving.parts.some((id) => typeof id !== 'string'))
    return failure('E_INPUT', 'Choose parts to move.', 'Give the run, view and one or more part IDs.')
  const { id, label } = moving.into ?? {}
  if (typeof id !== 'string' || !id.isWellFormed() || isKeyword(id, 'node') || refusal(id))
    return failure('E_INPUT', 'The new part needs a valid ID.', 'Use a name such as dispatch without spaces.')
  if (label !== undefined && (typeof label !== 'string' || !label.trim() || !label.isWellFormed() ||
    [...label].length > longLabel || /[^\P{Cc}\n]/u.test(label)))
    return failure('E_INPUT', 'The new name is empty, too long or unreadable.',
      'Use plain text up to ' + longLabel + ' characters.')
}

function selection(parent: ParsedView, { parts, into }: Moving) {
  const { nodes, groups } = parent
  const available = [...nodes, ...groups]
  const taken = available.find(({ id }) => id === into.id)
  if (taken) return failure('E_CONFLICT', 'This view already uses ' + into.id + '.',
    'Choose an unused ID.', { range: taken.range })
  const chosen = new Set(parts)
  for (const id of chosen)
    if (!available.some((part) => part.id === id))
      return failure('E_REFERENCE', 'There is no part ' + id + ' in ' + spelledPath(parent.path) + '.',
        'Choose a part or group in this view.', { range: parent.pathRange ?? parent.range })

  const around = [...chosen].map((id) => groupsAround(groups, id))
  const group = around[0].find((id) => around.every((chain) => chain.includes(id)))
  const moved = new Set(chosen)
  for (const part of available)
    if (groupsAround(groups, part.id).some((id) => chosen.has(id))) moved.add(part.id)
  if (nodes.every(({ id }) => moved.has(id)))
    return failure('E_INPUT', 'This would move every part.', 'Leave at least one part in the parent view.',
      { range: parent.pathRange ?? parent.range })
  for (const { id, range } of groups)
    if (!moved.has(id) && partsWithin(groups, id).every((part) => moved.has(part)))
      return failure('E_CONFLICT', 'This would leave ' + id + ' empty.', 'Choose the group ' + id + ' too.', { range })
  const frame = chosen.size === 1 ? groups.find(({ id }) => chosen.has(id)) : undefined
  const label = into.label ?? frame?.label ?? into.id
  return success({ moved, group, frame: frame?.id, label })
}

function references(document: Document, run: Root, parent: ParsedView, moved: Set<string>) {
  const borrowed = parent.nodes.find((node) => moved.has(node.id) && node.outside)
  if (borrowed) return failure('E_CONFLICT', borrowed.id + ' belongs to another view.',
    'Move it in its own view.', { range: borrowed.range })
  const paths = new Set([...moved].map((id) => join(parent.path, id)))
  for (const { part, view, range, syntax } of mentionsIn(document, run)) {
    if (!paths.has(part)) continue
    if (view !== parent.path || range.start < parent.range.start || range.start >= parent.range.end)
      return failure('E_CONFLICT', 'Another diagram refers to ' + spelledPath(part) + '.',
        'Remove that reference or leave the part here.', { range })
    if (syntax !== 'command') continue
    const action = parent.actions.find((a) => a.range.start <= range.start && a.range.end >= range.end)
    if (action?.name !== 'kind')
      return failure('E_CONFLICT', 'This command uses ' + spelledPath(part) + '.',
        'Remove the command or leave the part here.', { range })
  }
  const holder = [...parent.nodes, ...parent.groups].find((part) => moved.has(part.id) && part.inside)
  if (holder) return failure('E_CONFLICT', holder.id + ' already has a diagram inside.',
    'Leave this part in its view.', { range: holder.range })
}

function styles(block: Block, statements: FlowStatementNode[], moved: Set<string>) {
  for (const statement of statements) {
    if (statement.type === 'LinkStyle') {
      const { start, end } = statement.range
      const number = /^linkStyle\s+(\d+)/.exec(block.body.slice(start, end))
      if (number) {
        const after = start + number[0].length
        return failure('E_CONFLICT', 'Moving parts can change this link’s number.',
          'Remove the numbered linkStyle first.',
          { range: inMarkdown(block, { start: after - number[1].length, end: after }) })
      }
    }
    if (statement.type === 'Click') continue
    const named = targetsOf(statement, block.body).find(({ id }) => moved.has(id))
    const inline = statement.type === 'Chain' && statement.children.find(
      (child) => child.type === 'Node' && child.className && moved.has(child.name),
    )
    const range = named ?? (inline && inline.type === 'Node' && inline.nameRange)
    if (range) return failure('E_CONFLICT', 'This style names a part that would move.',
      'Remove the style or leave the part here.', { range: inMarkdown(block, range) })
  }
}

function routes(tree: Tree, parent: ParsedView, block: Block, moved: Set<string>, id: string) {
  const links: Link[] = []
  const crossing: Crossing[] = []
  const counts = new Map<string, Extraction['merged'][number]>()
  let drawn = 0
  for (const statement of statementsIn(tree.document.children)) {
    if (statement.type !== 'Chain') continue
    for (const original of statement.children) {
      if (original.type !== 'Edge') continue
      const { from, to, linkRange } = original
      const connector = block.body.slice(linkRange.start, linkRange.end).trim()
      const invisible = tree.model.edges[links.length].stroke === 'invisible'
      const spacer = invisible ? parent.spacers![links.length - drawn] : undefined
      const edge = invisible ? undefined : parent.edges[drawn++]
      const link: Link = { original, connector, edge, spacer }
      links.push(link)
      if (moved.has(from) === moved.has(to)) continue
      const now = { from: moved.has(from) ? id : from, to: moved.has(to) ? id : to }
      link.crossing = { from, to, label: edge?.label ?? '', now }
      crossing.push(link.crossing)
      if (original.label || invisible) continue
      const key = JSON.stringify([now.from, now.to, connector])
      const previous = counts.get(key)
      if (previous) {
        previous.count++
        link.merged = true
      } else counts.set(key, { ...now, count: 1 })
    }
  }
  return { links, crossing, merged: [...counts.values()].filter(({ count }) => count > 1) }
}

function nameOf(document: Document, parent: ParsedView) {
  if (parent.pathRange) return parent.path
  const taken = new Set(document.roots.filter(({ views }) => views[0] !== parent).map(({ path }) => path))
  let path = parent.path
  for (let n = 2; taken.has(path); n++) path = 'diagram-' + n
  return path
}

/** Resolves a request against the same run, references and parser that produced the drawing. */
export function planMove(document: Document, moving: Moving): Result<Plan> {
  const invalid = requestProblem(moving)
  if (invalid) return invalid
  const run = document.roots[moving.root]
  const errors = run && errorsInRun(document, run)
  if (errors?.length) return { ok: false, diagnostics: errors }
  const parent = run?.views.find(({ path }) => path === moving.view)
  if (!parent && !document.roots.length) {
    const errors = document.diagnostics.filter(({ code }) => code.startsWith('E_'))
    if (errors.length) return { ok: false, diagnostics: errors }
  }
  if (!parent) return failure('E_REFERENCE', 'There is no view ' + moving.view + ' in this run.',
    'Choose a view from the document.')
  const block = document.blocks.find(({ range }) => range.start === parent.range.start)
  if (!block?.marker || block.range.column !== 1 || !block.closed) {
    const range = block?.marker
      ? { start: block.range.start, end: block.range.start + block.marker.length,
          line: block.range.line, column: block.range.column }
      : parent.pathRange ?? parent.range
    return failure('E_UNSUPPORTED', 'This diagram needs a fence of its own.',
      'Put it outside any quote or list, with the fence at the start of the line.', { range })
  }
  if (parent.type) {
    const header = /[\w-]+/.exec(codeOf(block.body))
    const range = header ? inMarkdown(block, { start: header.index, end: header.index + header[0].length })
      : parent.range
    return failure('E_UNSUPPORTED', 'Only flowcharts can be split.', 'Choose a flowchart.', { range })
  }
  const selected = selection(parent, moving)
  if (!selected.ok) return selected
  const { moved } = selected.value
  const tree = parseGraph(block.body)
  const statements = [...statementsIn(tree.document.children)]
  const conflict = references(document, run, parent, moved) ?? styles(block, statements, moved)
  if (conflict) return conflict
  const id = moving.into.id
  const path = nameOf(document, parent)
  return success({ parent, block, statements, id, path, ...selected.value, ...routes(tree, parent, block, moved, id) })
}
