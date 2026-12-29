/** Splits only the statements that touch the selection, using the author's spellings in both views. */
import type { FlowChainStmt, FlowSubgraph } from '@mermaid-js/diagram-flowchart/language'
import { join, spelledPath } from '../../paths.js'
import type { Range } from '../../source/mermaid/parse.js'
import { applyEdits, type Edit } from '../edits.js'
import { inMarkdown, type Plan } from './plan.js'

const written = ({ block }: Plan, { start, end }: Range) => block.body.slice(start, end)
const arrow = (from: string, connector: string, to: string) => [from, connector, to].join(' ')
const at = (start: number) => ({ start, end: start })

function declaration({ id, label }: Plan) {
  const escaped = label.replace(/["#&<>`\\]/g, (c) => '#' + c.charCodeAt(0) + ';').replaceAll('\n', '<br/>')
  return id + '["' + escaped + '"]'
}

function headerOf(plan: Plan, group: FlowSubgraph) {
  const start = group.range.start
  const { range } = group.title!
  const bracket = written(plan, { start, end: range.start }).trimEnd().endsWith('[')
  const end = bracket ? plan.block.body.indexOf(']', range.end) + 1 : range.end
  return { start, end }
}

const touchesSelection = (plan: Plan, chain: FlowChainStmt) =>
  chain.children.some((child) => child.type === 'Node' && plan.moved.has(child.name))

/** A link after the last group names a part but can't put it in a group. */
function neededMentions(plan: Plan) {
  const groups = new Map(plan.parent.nodes.map(({ id, group }) => [id, group]))
  const named = new Set<string>()
  const candidates = new Map<string, number>()
  const enclosing = new Map<FlowChainStmt, string>()
  for (const statement of plan.statements) {
    if (statement.type === 'Subgraph' && !plan.moved.has(statement.name))
      for (const child of statement.children)
        if (child.type === 'Chain') enclosing.set(child, statement.name)
    if (statement.type === 'Embed') named.add(statement.name)
    if (statement.type !== 'Chain') continue
    const group = enclosing.get(statement) ?? null
    const rewritten = touchesSelection(plan, statement)
    for (const child of statement.children) {
      if (child.type === 'Edge') {
        if (plan.moved.has(child.from) || plan.moved.has(child.to)) continue
        for (const id of [child.from, child.to]) if (groups.get(id) === group) named.add(id)
      } else if (groups.get(child.name) === group) {
        if (!rewritten || child.shape || child.dataRange || child.className) named.add(child.name)
        else if (!candidates.has(child.name)) candidates.set(child.name, child.range.start)
      }
    }
  }
  for (const { from, to } of plan.crossing)
    for (const id of [from, to]) if (groups.get(id) === null) named.add(id)
  for (const id of named) candidates.delete(id)
  return new Set(candidates.values())
}

function keptIn(plan: Plan, chain: FlowChainStmt, needed: Set<number>) {
  const lines = written(plan, chain.range).match(/^[ \t]*%%[^\n]*/gm)?.map((line) => line.trimStart()) ?? []
  for (const child of chain.children) {
    if (child.type === 'Node') {
      if (plan.moved.has(child.name)) continue
      if (child.shape || child.dataRange || child.className || needed.has(child.range.start))
        lines.push(written(plan, child.range))
    } else if (!plan.moved.has(child.from) && !plan.moved.has(child.to)) {
      lines.push(arrow(child.from, written(plan, child.linkRange).trim(), child.to))
    }
  }
  return lines
}

function movedDeclarations(plan: Plan) {
  const parts = new Map<string, string>()
  for (const statement of plan.statements) {
    if (statement.type !== 'Chain') continue
    for (const node of statement.children) {
      if (node.type !== 'Node' || !plan.moved.has(node.name)) continue
      if (!parts.has(node.name) || node.shape || node.dataRange) parts.set(node.name, written(plan, node.range))
    }
  }
  return parts
}

function insideParts(plan: Plan) {
  const { moved, parent, statements, frame } = plan
  const declarations = movedDeclarations(plan)
  const around = (id?: string | null) => id && moved.has(id) && id !== frame ? id : undefined
  function members(group?: string): string[] {
    const lines = parent.nodes
      .filter((node) => moved.has(node.id) && around(node.group) === group)
      .map((node) => declarations.get(node.id)!)
    for (const child of statements) {
      if (child.type !== 'Subgraph' || !moved.has(child.name) || child.name === frame) continue
      const enclosing = parent.groups.find(({ id }) => id === child.name)!.parent
      if (around(enclosing) !== group) continue
      lines.push(written(plan, headerOf(plan, child)))
      for (const item of child.children)
        if (item.type === 'Direction') lines.push('  ' + written(plan, item.range))
      lines.push(...members(child.name).map((line) => '  ' + line), 'end')
    }
    return lines
  }
  return members()
}

/** The first link that leads in from outside. Written before the parts, it makes the drawing start where a reader comes in. */
const entryOf = ({ links, moved }: Plan) =>
  links.find(({ drawInside, crossing }) => drawInside && crossing && moved.has(crossing.to))

function insideLines(plan: Plan) {
  const written = ({ original, connector }: Plan['links'][number]) => arrow(original.from, connector, original.to)
  const entry = entryOf(plan)
  const others = plan.links.filter((link) => link.drawInside && link !== entry)
  return [...(entry ? [written(entry)] : []), ...insideParts(plan), ...others.map(written)]
}

function parentLinks(plan: Plan) {
  const lines: string[] = []
  for (const { crossing, connector, merged } of plan.links) {
    if (!crossing || merged) continue
    const { from, to } = crossing.now
    lines.push(arrow(from, connector, to))
  }
  return lines
}

function changesInGraph(plan: Plan, replace: (range: Range, lines: string[]) => void) {
  const { moved, statements } = plan
  const rules: string[] = []
  const needed = neededMentions(plan)
  for (const statement of statements) {
    const { range } = statement
    if (statement.type === 'Chain') {
      if (touchesSelection(plan, statement)) replace(range, keptIn(plan, statement, needed))
    } else if (statement.type === 'Subgraph') {
      const end = range.end - 'end'.length
      if (moved.has(statement.name)) {
        replace(headerOf(plan, statement), [])
        for (const child of statement.children) if (child.type === 'Direction') replace(child.range, [])
        replace({ start: end, end: range.end }, [])
      } else if (statement.name === plan.group) {
        replace(at(end), ['  ' + declaration(plan), ''])
      }
    } else if (statement.type === 'Click' && statement.refs.some((id) => moved.has(id))) {
      rules.push(written(plan, range))
      replace(range, [])
    } else if (statement.type === 'LinkStyle' ||
      (statement.type === 'ClassDef' && statement.refs.includes('default'))) {
      rules.push(written(plan, range))
    }
  }
  return rules
}

/** Appends graph statements before any commands, and gives an unnamed parent a path after its marker. */
function completeParent(plan: Plan, markdown: string, edits: Edit[], eol: string) {
  const { parent, block } = plan
  const lines = parentLinks(plan)
  if (!plan.group) lines.unshift(declaration(plan))
  const marker = parent.actions.find(({ name }) => name === 'relay')
  const name = '%%@view ' + spelledPath(plan.path) + ' ' + JSON.stringify(parent.title || 'System')
  if (!parent.pathRange && !marker) lines.push('%%@relay 1', name)
  if (lines.length) {
    const row = marker ? block.mapping.find((line) => line.line === marker.range.line)! : block.mapping.at(-1)!
    const start = marker ? row.start : row.end + row.eol.length
    const indent = marker ? markdown.slice(start, marker.range.start) : ''
    const range = { ...at(start), line: row.line + (marker ? 0 : 1), column: 1 }
    const text = lines.map((line) => indent + line + '\n').join('').replaceAll('\n', eol)
    edits.push({ range, text })
  }
  if (!parent.pathRange && marker) {
    const { end, line, column, start } = marker.range
    edits.push({ range: { ...at(end), line, column: column + end - start }, text: eol + name })
  }
}

function appendFence(plan: Plan, lines: string[], eol: string): Edit {
  const { marker, range, mapping } = plan.block
  const last = mapping.at(-1)!
  const column = range.end - last.end - last.eol.length + 1
  const text = ['', '', marker + 'mermaid', ...lines, marker].join('\n').replaceAll('\n', eol)
  return { range: { ...at(range.end), line: last.line + 1, column }, text }
}

function graphEdits(markdown: string, plan: Plan, eol: string) {
  const { block } = plan
  const edits: Edit[] = []
  const replace = (place: Range, lines: string[]) => {
    const range = inMarkdown(block, place)
    const before = markdown.slice(range.start - range.column + 1, range.start)
    const indent = /^\s*/.exec(before)![0]
    if (!lines.length && before === indent) {
      const rest = /^[ \t]*(?:\r\n?|\n)/.exec(markdown.slice(range.end))
      if (rest) {
        range.start -= indent.length
        range.column = 1
        range.end += rest[0].length
      }
    }
    edits.push({ range, text: lines.join('\n' + indent).replaceAll('\n', eol) })
  }
  const rules = changesInGraph(plan, replace)
  completeParent(plan, markdown, edits, eol)
  return { edits, rules }
}

/** Returns non-overlapping edits in the source document and the text they produce. */
export function writeMove(markdown: string, plan: Plan) {
  const { block, parent, moved, statements } = plan
  const eol = block.mapping[0].eol
  const { edits, rules } = graphEdits(markdown, plan, eol)
  const view = join(plan.path, plan.id)
  const indent = ' '.repeat((parent.actions[0]?.range.column ?? 1) - 1)
  const lines = [...insideLines(plan), ...rules, '%%@relay 1', '%%@view ' + spelledPath(view)]
  const [header] = statements
  const opening = header.type === 'Header' && plan.direction !== parent.direction
    ? header.keyword + ' ' + plan.direction : written(plan, header.range)
  const inside = [opening, ...lines.map((line) => indent + line)]
  for (const { name, args, range } of parent.actions) {
    if (name !== 'kind' || !moved.has(args[0])) continue
    const row = block.mapping.find((line) => line.line === range.line)!
    inside.push(markdown.slice(row.start, row.end))
    edits.push({ range: { ...range, start: row.start, end: row.end + row.eol.length, column: 1 }, text: '' })
  }
  edits.push(appendFence(plan, inside, eol))
  edits.sort((a, b) => a.range.start - b.range.start)
  const parts = parent.nodes.map(({ id }) => id).filter((id) => moved.has(id))
  return { markdown: applyEdits(markdown, edits), edits, view, parts, crossing: plan.crossing, merged: plan.merged }
}
