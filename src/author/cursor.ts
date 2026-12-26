/** Maps an editor offset to a command and recovers the surrounding view while the author types. */
import { blocks } from '../markdown/blocks.mjs'
import { compileDocument, type Block, type LineMap } from '../markdown/index.js'
import { outerSource } from '../source/mermaid/embeds.js'
import { diagramType } from '../source/mermaid/header.js'

/** A command inside an embedded view is blank in the enclosing diagram's source. */
function enclosing(block: Block, at: number) {
  let body = block.body
  let opening = block.range.line
  for (let depth = 0; depth <= 4; depth++) {
    const outer = outerSource(body)
    if (outer[at] === '%') return { type: diagramType(body), opening }
    const before = outer.slice(0, at).trimEnd()
    const start = outer.indexOf('\n', before.length) + 1
    const end = outer.indexOf('}', at)
    if (!start || start > at || end < 0) return
    opening += before.split('\n').length
    body = body.slice(start, end)
    at -= start
  }
}

/** Finds the command name and its original Markdown offsets, including any list or quote indentation. */
export function commandAt(markdown: string, offset: number) {
  if (typeof markdown !== 'string' || !Number.isInteger(offset) || offset < 0 || offset > markdown.length ||
      !markdown.isWellFormed() || /[\uDC00-\uDFFF]/.test(markdown[offset])) return
  const fences: Block[] = blocks(markdown, 'markdown-it')
  const block = fences.find(({ range }) => range.start < offset && offset < range.end)
  if (!block?.closed || new TextEncoder().encode(block.body).length > 32768) return
  const line = block.mapping.find(({ start, end }) => start <= offset && offset <= end)
  if (!line) return
  const left = line.start + line.prefix.length
  const match = /^[ \t]*%%@([^ \t]*)/.exec(markdown.slice(left, line.end))
  if (!match) return
  const start = left + match[0].indexOf('%')
  if (offset < start) return
  const scope = enclosing(block, line.offset + line.synthetic + start - left)
  if (!scope?.type) return
  const end = left + match[0].length
  return { fences, block, line, opening: scope.opening, type: scope.type, name: match[1], range: { start, end } }
}

/** Reads complete arguments before the current word, keeping spaces and escapes inside quotes. */
export function argumentsAt(markdown: string, end: number, offset: number) {
  const args: string[] = []
  let quoted = false
  let start = end
  for (let i = end; i < offset; i++) {
    const ch = markdown[i]
    if (quoted && ch === '\\') i++
    else if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === ' ' || ch === '\t')) {
      if (i > start) args.push(markdown.slice(start, i))
      start = i + 1
    }
  }
  if (!quoted) return { args, range: { start, end: offset } }
}

function blank(markdown: string, lines: LineMap[]) {
  const pieces = []
  let from = 0
  for (const line of lines) {
    const start = line.start + line.prefix.length
    pieces.push(markdown.slice(from, start), ' '.repeat(line.end - start))
    from = line.end
  }
  return pieces.join('') + markdown.slice(from)
}

/** Looks up the view by its opening line because blanking its last command can shorten its range. */
export function viewAt(markdown: string, cursor: NonNullable<ReturnType<typeof commandAt>>) {
  const { fences, block, line, opening } = cursor
  function read(lines: LineMap[]) {
    const compiled = compileDocument(blank(markdown, lines), { mode: 'warn' })
    if (!compiled.ok) return
    const document = compiled.value
    const root = document.roots.find(({ views }) => views.some((v) => v.fence.start === block.range.start))
    const view = root?.views.find((v) => v.fence.start === block.range.start &&
      (v.range.start === v.fence.start ? v.fence.line : v.pathRange?.line) === opening)
    if (root && view) return { document, root, view }
  }
  const written = (row: LineMap) => markdown.slice(row.start + row.prefix.length, row.end)
  // A mistake in one fence takes the views inside it along, so the commands of every fence go.
  const commands = fences.flatMap(({ mapping }) => mapping)
    .filter((row) => row === line || /^[ \t]*%%@(?!(?:relay|view)\b)/.test(written(row)))
  // An unfinished view line hides the whole fence.
  const views = block.mapping.filter((row) => /^[ \t]*%%@view\b/.test(written(row)))
  return read([line]) ?? read(commands) ??
    read([...commands, ...views].sort((a, b) => a.start - b.start))
}
