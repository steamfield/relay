/** Binds colors and web links to the parts and groups a diagram actually draws. */
import type { ClassSimpleStmt, ClassStatementNode } from '@mermaid-js/diagram-class/language'
import type { ErSimpleNode, ErStatementNode } from '@mermaid-js/diagram-er/language'
import type { StateSimpleStmt, StateStatementNode } from '@mermaid-js/diagram-state/language'
import type { Authored } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { address, ignore, ignoredWarnings, placesOf, targetsOf, type Ignored } from './clicks.js'
import type { Locate, Range } from './parse.js'
import { mention } from './reading.js'
import type { StateGraph } from './state.js'
import { apply, assign, declarations, type Assignment } from './styles.js'

type StyledGraph = Pick<StateGraph, 'nodes' | 'groups' | 'styles' | 'warnings'> & {
  type: 'state' | 'er' | 'class'
}
type TableStyle = (ErSimpleNode | ClassSimpleStmt) & { type: 'Style' | 'ClassDef' }
type Statement = StateStatementNode | TableStyle | Assignment

const colorsOfMarks = 'colors for starts, ends, choices, forks and joins'

/**
 * Finds the IDs a statement names. After a comma and a blank, Mermaid keeps the blank in the list of a class, and
 * leaves the rest of the list out of a style.
 */
function targets(statement: StateSimpleStmt | TableStyle, source: string) {
  const { type, range } = statement
  const refs = statement.refs.map((ref) => ref.trim())
  const list = type === 'Style' && /^\S+\s+([^,\s"]+(?:\s*,\s*[^,\s"]+)+)/.exec(source.slice(range.start, range.end))
  const written = list ? list[1].split(',').map((id) => id.trim()) : []
  return targetsOf({ type, range, refs: written.length > refs.filter(Boolean).length ? written : refs }, source)
    .filter(({ id }) => id)
}

/** Finds the classes in a `cssClass` that Mermaid gives no symbol, because they have a blank beside them. */
export function missedClasses({ refs, range }: ClassSimpleStmt, source: string) {
  const written = refs.slice(0, -1)
  return placesOf(written.map((ref) => ref.trim()), source, source.indexOf('"', range.start) + 1)
    .filter(({ id }, i) => id && written[i] !== id)
    .map(({ id: name, start }) => {
      const id = name.replace(/~.*/, '')
      return { id, start, end: start + id.length }
    })
}

/**
 * Records even a reference inside a composite, so a rename keeps the source consistent.
 * @throws A positioned diagnostic at an invalid name.
 */
export function mentionTargets(graph: StateGraph, statement: StateSimpleStmt, source: string, locate: Locate) {
  for (const { id, ...range } of targets(statement, source)) mention(graph, id, locate(range))
}

function linkState(graph: StyledGraph, statement: StateSimpleStmt, source: string, locate: Locate) {
  const [target] = targets(statement, source)
  const node = graph.nodes.find(({ id }) => id === target.id)
  if (!node || node.mark || node.attached)
    fail('E_REFERENCE', locate(target), 'This link needs a state.', 'Name a state that has no states inside it.')
  node.href = address(source, statement.range, locate)
}

/**
 * Reads the colors and clicks after every ID has its final shape. Mermaid ignores them inside a composite.
 * @throws A positioned diagnostic at an invalid color, link or target.
 */
export function readSimpleStyles(
  graph: StyledGraph, statements: Statement[], source: string, locate: Locate,
) {
  const { styles } = graph
  const parts = new Set(graph.nodes.filter((node) =>
    graph.type === 'class' ? node.shape === 'square' : !node.attached && !node.mark,
  ).map(({ id }) => id))
  const marks = new Set(graph.nodes.filter(({ mark }) => mark).map(({ id }) => id))
  const groups = new Set(graph.groups.filter((group) => !group.region).map(({ id }) => id))
  const ignored: Ignored = new Map()
  const assignments: Assignment[] = []
  const direct = new Map<string, Authored>()
  const addClass = (targets: string[], name: string, end: number) => {
    const range = locate({ start: end - name.length, end })
    if (targets.some((id) => marks.has(id))) ignore(ignored, colorsOfMarks, range)
    assignments.push({ targets, name, range })
  }
  for (const statement of statements) {
    if ('targets' in statement) assignments.push(statement)
    else if (statement.type === 'Transition') {
      for (const { name: id, className: name, range: { end } } of statement.children)
        if (name) addClass([id], name, end)
    } else if (statement.type === 'Class') {
      const name = statement.refs.at(-1)!
      addClass(targets(statement, source).map(({ id }) => id), name, statement.range.end)
    } else if (statement.type === 'ClassDef') {
      const { paint } = declarations(statement, source, locate, ignored)
      for (const name of statement.refs) styles.classes.set(name, { ...styles.classes.get(name), ...paint })
    } else if (statement.type === 'Style') {
      const { paint } = declarations(statement, source, locate, ignored)
      for (const target of targets(statement, source)) {
        if (parts.has(target.id) || groups.has(target.id)) apply(direct, target.id, paint)
        else if (marks.has(target.id)) ignore(ignored, colorsOfMarks, locate(target))
        else ignore(ignored, 'styles for missing parts', locate(target))
      }
    } else if (statement.type === 'Click') linkState(graph, statement, source, locate)
  }
  assign(styles, assignments, parts, groups)
  for (const [id, paint] of direct) apply(parts.has(id) ? styles.parts : styles.groups, id, paint)
  graph.warnings.push(...ignoredWarnings(ignored))
}

/** Mermaid's class statements put the targets and the colors in one list. Its symbols tell them apart. */
export function tableStyles(
  nodes: (ErStatementNode | ClassStatementNode)[],
  symbols: readonly { kind: string; name: string; range: Range }[],
  source: string,
  locate: Locate,
  colorKind: 'class' | 'cssClass',
) {
  const styles: Statement[] = []
  let cursor = 0
  for (const node of nodes) {
    if (node.type === 'Style' || node.type === 'ClassDef') styles.push({ ...node, type: node.type })
    const inline = node.type === 'Entity' && node.classNames
    if (node.type !== 'Class' && node.type !== 'CssClass' && !inline) continue
    while (symbols[cursor]?.range.start < node.range.start) cursor++
    const targets = node.type === 'CssClass' ? missedClasses(node, source).map(({ id }) => id) : []
    while (symbols[cursor]?.range.start < node.range.end) {
      const { kind, name, range } = symbols[cursor++]
      if (kind === colorKind) styles.push({ targets, name, range: locate(range) })
      else targets.push(name)
    }
  }
  return styles
}
