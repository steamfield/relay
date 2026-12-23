/** Reads the colors an author gives parts, groups and links, from every Mermaid statement that can set one. */
import { readColor } from '../../color/value.js'
import type { Authored, Edge, Span, Styles } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { ignore, partIds, statementsIn, targetsOf, type Ignored } from './clicks.js'
import type { Locate, Range, Tree } from './parse.js'

/** The colors of one source, before its links have their final IDs. */
export interface WrittenStyles {
  parts: Map<string, Authored>
  groups: Map<string, Authored>
  /** By Mermaid's own number for a link, which counts `~~~` too. */
  links: Map<number, Authored>
  /** The colors behind a `rect`, by the key of its ground. */
  grounds: Map<string, Authored>
  /** Every class the source defines or uses, for `%%@legend`. */
  classes: Map<string, Authored>
}

/** Starts one view's collection of colors. */
export const noStyles = (): WrittenStyles => ({
  parts: new Map(),
  groups: new Map(),
  links: new Map(),
  grounds: new Map(),
  classes: new Map(),
})

/**
 * Checks a value without committing to a background for a transparent color.
 * @throws A positioned diagnostic for a color Relay can't read.
 */
export function writtenColor(color: string, range: Span, origin: string) {
  if (!readColor(color, '#ffffff'))
    fail(
      'E_SYNTAX', range,
      'Relay can’t read the color ' + color.slice(0, 60) + '.',
      'Use a color name or a hex value such as #f4a6a0.',
    )
  return { color, range, origin }
}

const properties = new Map<string, 'fill' | 'line' | 'text'>([
  ['fill', 'fill'], ['stroke', 'line'], ['color', 'text'],
])

/**
 * Uses only written declarations. Mermaid adds a fill of its own to link styles.
 * @throws A positioned diagnostic for an incomplete rule or an unreadable color.
 */
export function declarations(
  statement: { type: string; range: Range; id: string }, source: string, locate: Locate, ignored: Ignored,
) {
  const { start, end } = statement.range
  // A final hex value can include Mermaid's statement separator in its token.
  const text = source.slice(start, end).replace(/;\s*$/, '')
  const rule = /^\S+\s+([^,\s]+(?:\s*,\s*[^,\s]+)*)\s+/.exec(text)
  if (!rule)
    fail('E_SYNTAX', locate(statement.range), 'Incomplete style.', 'Write a rule such as style a fill:navy.')
  const [prefix, target] = rule
  const offset = start + prefix.length
  const body = text.slice(prefix.length)
  const paint: Authored = {}
  const origin = statement.type === 'ClassDef' ? target : statement.id
  const curve = statement.type === 'LinkStyle' && /^interpolate\s+\S+\s*/.exec(body)
  if (curve) ignore(ignored, 'interpolate', locate({ start: offset, end: offset + 'interpolate'.length }))
  let cursor = curve ? curve[0].length : 0
  // A dash pattern can itself contain commas, as in stroke-dasharray:9,5.
  for (const item of body.slice(cursor).split(/(?<!\\),(?!\s*\d)/)) {
    const at = offset + cursor
    cursor += item.length + 1
    const colon = item.indexOf(':')
    const key = (colon < 0 ? item : item.slice(0, colon)).trim().toLowerCase()
    const property = properties.get(key)
    if (!property) {
      const first = at + item.length - item.trimStart().length
      if (key) ignore(ignored, key, locate({ start: first, end: first + key.length }))
      continue
    }
    const raw = colon < 0 ? '' : item.slice(colon + 1)
    const color = raw.trim()
    if (!color) {
      const start = at + item.length - item.trimStart().length
      fail('E_SYNTAX', locate({ start, end: start + key.length }), 'Missing color.', 'Give ' + key + ' a color.')
    }
    const first = at + item.length - raw.trimStart().length
    paint[property] = writtenColor(color, locate({ start: first, end: first + color.length }), origin)
  }
  return { target, paint }
}

/** A class applied to one or more IDs at its written name. */
export interface Assignment {
  targets: string[]
  name: string
  range: Span
}

/** A named swatch and an explicit fill compete for the same place. An earlier fill stays for a name nobody defines. */
export function apply<K>(map: Map<K, Authored>, id: K, paint: Authored) {
  const previous = map.get(id)
  const merged = { ...previous, ...paint }
  if (paint.fill) delete merged.swatch
  if (Object.keys(merged).length) map.set(id, merged)
}

/** Binds classes after the last definition, even for an earlier inline name. */
export function assign(
  written: WrittenStyles, assignments: Assignment[], parts: Set<string>, groups: Set<string>,
  links = new Map<string, number>(),
) {
  const defaults = written.classes.get('default')
  if (defaults) for (const id of parts) apply(written.parts, id, defaults)
  for (const { targets, name, range } of assignments) {
    const defined = written.classes.get(name)
    const paint = defined && !defined.swatch ? defined : { swatch: { name, range } }
    if (!defined) written.classes.set(name, paint)
    for (const id of targets) {
      const number = links.get(id)
      if (number !== undefined) apply(written.links, number, paint)
      else if (groups.has(id)) apply(written.groups, id, paint)
      else if (parts.has(id)) apply(written.parts, id, paint)
    }
  }
}

/**
 * Reads `classDef`, `class`, `:::`, `style` and `linkStyle`. A later one wins, property by property.
 *
 * @param ignored - Takes what these statements ask for that Relay leaves out.
 * @throws A positioned diagnostic at a color Relay can't read.
 */
export function readStyles(tree: Tree, source: string, ignored: Ignored): WrittenStyles {
  const { document, locate, model } = tree
  const written = noStyles()
  const parts = partIds(tree)
  const assignments: Assignment[] = []
  const direct = new Map<string, Authored>()
  const numbered = new Map<number, Authored>()
  for (const statement of statementsIn(document.children)) {
    if (statement.type === 'Chain') {
      for (const child of statement.children) {
        if (child.type !== 'Node' || !child.className) continue
        const name = child.className
        // Shape data such as @{ shape: docs } can follow the name.
        const start = source.lastIndexOf(':::' + name, child.range.end) + ':::'.length
        assignments.push({ targets: [child.name], name, range: locate({ start, end: start + name.length }) })
      }
    } else if (statement.type === 'Class') {
      const name = statement.refs.at(-1)!
      const { end } = statement.range
      const range = locate({ start: end - name.length, end })
      assignments.push({ targets: statement.refs.slice(0, -1), name, range })
    } else if (statement.type === 'ClassDef') {
      const { paint } = declarations(statement, source, locate, ignored)
      for (const name of statement.refs) written.classes.set(name, { ...written.classes.get(name), ...paint })
    } else if (statement.type === 'Style') {
      const [target] = statement.refs
      if (!parts.has(target) && !model.subgraphs.some(({ id }) => id === target)) {
        ignore(ignored, 'styles for missing parts', locate(targetsOf(statement, source)[0]))
      } else apply(direct, target, declarations(statement, source, locate, ignored).paint)
    } else if (statement.type === 'LinkStyle') {
      const { target, paint } = declarations(statement, source, locate, ignored)
      if (target === 'default') model.edges.forEach((_, number) => apply(written.links, number, paint))
      else for (const number of target.split(',')) apply(numbered, Number(number), paint)
    }
  }
  const groups = new Set(model.subgraphs.map(({ id }) => id))
  const links = new Map<string, number>()
  model.edges.forEach((edge, number) => {
    if (edge.isUserDefinedId) links.set(edge.id, number)
  })
  assign(written, assignments, parts, groups, links)
  for (const [id, paint] of direct) apply(parts.has(id) ? written.parts : written.groups, id, paint)
  for (const [number, paint] of numbered) apply(written.links, number, paint)
  return written
}

/** A `%%@legend` line: the class it explains and the words. */
export interface LegendLine {
  name: string
  label: string
}

/** Gives each color its place in the original Markdown, including inside a quoted list. */
function placed(paint: Authored, locate: (span: Span) => Span): Authored {
  const color: Authored = {}
  for (const key of ['fill', 'line', 'text'] as const) {
    const value = paint[key]
    if (value) color[key] = { ...value, range: locate(value.range) }
  }
  if (paint.swatch) color.swatch = { ...paint.swatch, range: locate(paint.swatch.range) }
  return color
}

/** Gives links their IDs and joins the legend's words to the colors they explain. */
export function placeStyles(
  written: WrittenStyles,
  edges: (Pick<Edge, 'id'> & { number: number })[],
  legend: LegendLine[],
  locate: (span: Span) => Span,
): { styles?: Styles; notes: string[] } {
  const notes: string[] = []
  const explained = new Set(legend.map(({ name }) => name))
  for (const name of written.classes.keys())
    if (name !== 'default' && !explained.has(name))
      notes.push('Use %%@legend to explain ' + name + '.')
  const links = new Map<string, Authored>()
  for (const { id, number } of edges) {
    const paint = written.links.get(number)
    if (paint) links.set(id, placed(paint, locate))
  }
  const { parts, groups, grounds } = written
  if (!parts.size && !groups.size && !grounds.size && !links.size && !legend.length) return { notes }
  const mapped = (entries: Map<string, Authored>) =>
    new Map([...entries].map(([id, color]) => [id, placed(color, locate)]))
  const rows = legend.map(({ name, label }) => ({ label, color: placed(written.classes.get(name)!, locate) }))
  const styles = { parts: mapped(parts), groups: mapped(groups), grounds: mapped(grounds), links, legend: rows }
  return { styles, notes }
}
