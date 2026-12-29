/** Apply the host's ownership policy before surfacing graph diagnostics. */
import { onLines } from './notices.js'
import { scan } from './scanner.mjs'
import { issue } from './diagnostic.mjs'
import { project } from './graph.mjs'
import { outerSource } from './mermaid/embeds.js'
import { codeOf } from './mermaid/parse.js'
import { diagramType, startWords } from './mermaid/header.js'
import { readPath, segment } from '../paths.js'
import { joined } from '../sentences.js'
import { pictureNames } from '../picture/kinds.js'

const maxDepth = 4
const maxViews = 50
const orphan = /^[ \t]*%%@(view|step|take|send|then|state|kind|poster|owner|summary|rows|subtitle|same|legend|changes)(?=\s|$)/m

function span(block, start, size) {
  const before = block.body.slice(0, start)
  return block.locate({
    line: before.split('\n').length,
    column: start - before.lastIndexOf('\n'),
    start,
    end: start + size,
  })
}

/** Only a view inside another one has earlier views to borrow a part from. */
function standalone(view, mode) {
  if (mode !== 'direct' && view.path.includes('.')) return
  const borrowed = view.actions.find((action) => action.name === 'same')
  return (
    borrowed &&
    issue(
      'E_REFERENCE',
      'There is no earlier view to take this part from.',
      'Use %%@same only in a view inside another diagram of the same document.',
      borrowed.argumentRanges[1],
    )
  )
}

/** In a document, a view inside a part has the part's name. A chart keeps its own title as a heading, and others lose it. */
function titledByParent(view) {
  if (!view.title) return view
  if (view.picture) return { ...view, picture: { ...view.picture, title: view.title } }
  const warning = issue(
    'W_IGNORED',
    'This view is titled by the part it opens.',
    view.plan ? 'Remove the plan’s title.' : 'Remove the title from the front matter.',
    view.pathRange,
  )
  return { ...view, warnings: [...view.warnings, { ...warning, severity: 'warning' }] }
}

function scannerIssue(block, diagnostic) {
  const { range, places, code, repair, related } = diagnostic
  const message = places
    ? onLines(diagnostic.message, 'and')(places.map((place) => block.locate(place).line))
    : diagnostic.message
  const location = block.locate(range)
  const problem = issue(code, message, repair, location, related && block.locate(related))
  if (message.startsWith('Unclosed block:') && message.includes('`mermaid '))
    problem.repair = 'Close the block with } on its own line. A { at the end of a line opens another level.'
  // A choice is only safe to apply at an exact token.
  if (diagnostic.expected && location !== block.range) return { ...problem, expected: diagnostic.expected }
  return problem
}

/** Each body starts on a fresh line. The outer locator restores Markdown prefixes and line endings. */
function bodyBlock(block, { body: { start, end }, idRange, range }) {
  const body = block.body.slice(start, end).replace(/\r?\n$/, '')
  // The visible text has an exact place. The indent of a list can be a tab the host has split.
  const first = span(block, start + Math.max(0, body.search(/\S/)), 0)
  const last = span(block, start + body.trimEnd().length, 0)
  return {
    body,
    range: { ...first, end: last.end, endLine: last.line, endColumn: last.column },
    fence: block.fence ?? block.range,
    pathRange: block.locate(idRange),
    locate: (token) =>
      block.locate({
        ...token,
        line: token.line + range.line,
        start: token.start + start,
        end: token.end + start,
      }),
  }
}

/** An embedded view gets its name from the part, even if the body is broken. */
function inside(block, context, depth) {
  const { body, pathRange } = block
  const type = diagramType(body)
  if (!type) {
    const first = /\S+/.exec(codeOf(body))
    if (!first)
      return {
        problem: issue('E_SYNTAX', 'Empty embedded diagram.', 'Add a diagram inside the braces.', pathRange),
      }
    return {
      problem: issue(
        'E_UNSUPPORTED',
        'Relay can’t draw this kind of diagram.',
        `Start with ${joined(startWords, 'or')}.`,
        span(block, first.index, first[0].length),
      ),
    }
  }
  return readView(block, type, outerSource(body), context, depth)
}

function missingOuterMarker(child) {
  const command = /^[ \t]*(%%@\S*)/m.exec(child.body)
  if (!command) return
  return issue(
    'E_SYNTAX',
    'An embedded command needs a marker on the outer diagram.',
    'Add %%@relay 1 after the outer graph.',
    span(child, command.index + command[0].indexOf('%'), command[1].length),
  )
}

function childrenOf(graph, block, context, depth) {
  const children = []
  for (const embed of graph.embeds ?? []) {
    const at = block.locate(embed.range)
    if (context.mode === 'direct')
      return {
        problem: issue(
          'E_UNSUPPORTED',
          'This graph holds several diagrams.',
          'Wrap the graph in a Mermaid fence and use compileDocument.',
          at,
        ),
      }
    if (depth >= maxDepth || ++context.count > maxViews) {
      const message = depth >= maxDepth
        ? 'Diagrams can nest four levels deep.'
        : 'A fence can hold up to 50 views.'
      return { problem: issue('E_LIMIT', message, 'Start a separate diagram.', at), wholeFence: true }
    }
    const child = bodyBlock(block, embed)
    const problem = !context.marked && missingOuterMarker(child)
    if (problem) return { problem, wholeFence: true }
    const selected = inside(child, context, depth + 1)
    if (selected.wholeFence || (context.fallback && ['E_UNSUPPORTED', 'E_LIMIT'].includes(selected.problem?.code)))
      return selected
    children.push({ id: embed.id, pathRange: child.pathRange, ...selected })
  }
  return { children }
}

function readView(block, type, outer, context, depth) {
  let graph, view
  try {
    graph = scan(block.body, type, outer)
    view = project(graph, block)
  } catch (error) {
    if (!error.diagnostic?.range) throw error
    return { problem: scannerIssue(block, error.diagnostic) }
  }
  if (depth) {
    if (view.pathRange)
      return {
        problem: issue(
          'E_CONFLICT',
          'An embedded diagram already has a path.',
          'Remove %%@view. The part gives this diagram its name.',
          view.pathRange,
        ),
      }
    view.pathRange = block.pathRange
  } else {
    const problem = standalone(view, context.mode)
    if (problem) return { problem }
  }
  const { children, ...refused } = childrenOf(graph, block, context, depth)
  if (refused.problem) return refused
  if (depth || (context.mode !== 'direct' && view.path.includes('.'))) view = titledByParent(view)
  if (view.plan) view.title ||= 'Plan'
  if (view.picture) view.title ||= pictureNames[view.picture.kind]
  return { view, children }
}

/**
 * Return a working view, a positioned diagnostic, or null for a host-owned block. In `warn` mode the result is
 * `lenient` for a fence without any Relay command, whose author only wrote Mermaid.
 */
export function select(block, mode) {
  const selection = read(block, mode)
  return selection && mode === 'warn' && !/^[ \t]*%%@/m.test(block.body) ? { ...selection, lenient: true } : selection
}

function read(block, mode) {
  const { body, range } = block
  const outer = outerSource(body)
  const marked = /^[ \t]*%%@relay(?=\s|$)/m.test(outer)
  const missing = !marked && outer.match(orphan)
  if (missing) {
    const at = missing.index + missing[0].indexOf('%')
    return {
      problem: issue(
        'E_SYNTAX',
        'Relay command without a marker.',
        'Insert %%@relay 1 before the commands.',
        span(block, at, 3 + missing[1].length),
      ),
    }
  }
  if (!marked && mode === 'marker') return null
  const fallback = (mode === 'plain' || mode === 'warn') && !marked
  const type = fallback ? diagramType(body) : undefined
  if (fallback && !type) return null
  if (body.length > 32768 || new TextEncoder().encode(body).length > 32768) {
    const problem = issue('E_LIMIT', 'Block exceeds 32 KiB.', 'Split the explanation.', range)
    if (fallback) problem.severity = 'warning'
    return { problem }
  }
  if (!block.closed)
    return {
      problem: issue('E_SYNTAX', 'Unclosed mermaid fence.', 'Close the fence with the opening delimiter.', range),
    }
  if (block.control)
    return {
      problem: issue('E_SYNTAX', 'Unexpected control character.', 'Remove the null character.', block.control),
    }
  const selection = readView(block, type, outer, { mode, fallback, marked, count: 1 }, 0)
  const { problem } = selection
  if (fallback && problem && ['E_UNSUPPORTED', 'E_LIMIT'].includes(problem.code)) problem.severity = 'warning'
  return selection
}

/** Retain only a unique, complete child declaration immediately following a valid marker. */
export function childDeclaration(block) {
  if (block.body.length > 32768) return
  const commands = [...outerSource(block.body).matchAll(/^[ \t]*%%@[^\n]*/gm)].map((m) => ({
    text: m[0].trim(),
    start: m.index,
  }))
  if (!/^%%@relay[ \t]+1$/.test(commands[0]?.text)) return
  if (commands.filter((c) => /^%%@view(?=\s|$)/.test(c.text)).length !== 1) return
  const written = commands[1]?.text.match(/^%%@view[ \t]+(.+)$/)?.[1] ?? ''
  const names = readPath(written)
  if (!names || names.length < 2) return
  return {
    path: names.map(({ id }) => segment(id)).join('.'),
    pathRange: span(block, block.body.indexOf(written, commands[1].start), written.length),
  }
}
