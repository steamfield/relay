/** Checks the parts and links in ER and class diagrams. A page never loads these checks. */
import type { Edge, End, Part, Row } from '../contract.js'
import { endWords, relationWords } from '../table-words.js'
import { check, id, lines, list, oneOf, optional, record, text, type Rule } from './check.js'
import { classLimits, erLimits, mostRows, type Limits } from '../limits.js'
import { paint } from './palette.js'
import { accessible, nodeFields, sceneFields, type SceneType } from './scene.js'
import { checkDrawings, tableGeometry } from './tables-geometry.js'
import { link, mark } from './views.js'

const sides = ['from', 'to'] as const
const keyOrder = ['primary', 'foreign', 'unique'] as const
const keys = list(oneOf(...keyOrder), keyOrder.length, 1)
const orderedKeys: Rule<NonNullable<Row['keys']>> = (input, at) => {
  const read = keys(input, at)
  for (const [i, key] of read.entries())
    if (i) check(keyOrder.indexOf(key) > keyOrder.indexOf(read[i - 1]), at + '[' + i + ']')
  return read
}

const field = record({
  name: text(80),
  type: text(80),
  keys: optional(orderedKeys),
  comment: optional(text(200)),
})
const partFields = {
  ...nodeFields,
  kind: oneOf('service'),
  status: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
}
const table = record({
  ...partFields,
  shape: oneOf('square'),
  sections: optional(list(record({ kind: oneOf('fields'), rows: list(field, mostRows, 1) }), 1, 1)),
})

const member = record({
  name: text(80),
  type: optional(text(80)),
  visibility: optional(oneOf('public', 'private', 'protected', 'package')),
  static: mark,
  abstract: mark,
})
const classNode = record({
  ...partFields,
  shape: oneOf('square', 'round', 'note'),
  label: lines(200),
  attached: optional(id),
  sections: optional(list(record({ kind: oneOf('fields', 'methods'), rows: list(member, mostRows, 1) }), 2, 1)),
})
const classPart: Rule<Part> = (input, at) => {
  const part = classNode(input, at)
  if (part.shape !== 'note') {
    check(!part.attached, at + '.attached')
    check([...part.label].length <= 80, at + '.label')
  }
  if (part.shape !== 'square')
    check(!part.sections && !part.subtitle && !part.href && !part.inside && !part.outside, at)
  if (part.sections?.length === 2) {
    const [fields, methods] = part.sections
    check(fields.kind === 'fields' && methods.kind === 'methods', at + '.sections')
    check(fields.rows.length + methods.rows.length <= mostRows, at + '.sections')
  }
  return part
}

const linkFields = <T extends End>(limits: Limits, end: Rule<T>) => ({
  from: id,
  to: id,
  label: lines(80, true, limits.labelLines),
  ends: record({ from: end, to: end }),
  endWords: optional(record({ from: optional(text(40)), to: optional(text(40)) })),
  style: oneOf('solid', 'dotted'),
  weight: oneOf('normal'),
  heavy: oneOf(false),
  paint: optional(paint),
})
const cardinality = oneOf('none', 'one', 'maybe', 'any', 'some')
const erRelation = link(linkFields(erLimits, cardinality))
const erLink: Rule<Edge> = (input, at) => {
  const edge = erRelation(input, at)
  const { from, to } = edge.ends
  check(!!edge.endWords === (from !== 'none' || to !== 'none'), at + '.endWords')
  for (const side of sides) {
    const mark = edge.ends[side]
    const words = mark === 'none' ? undefined : endWords[mark]
    check(edge.endWords?.[side] === words, at + '.endWords.' + side)
  }
  return edge
}

const classEnd = oneOf('none', 'open', 'triangle', 'diamond', 'hollow-diamond')
const classRelation = link({ ...linkFields(classLimits, classEnd), relation: mark })
const classLink: Rule<Edge> = (input, at) => {
  const edge = classRelation(input, at)
  const { from, to } = edge.ends
  const both = from !== 'none' && to !== 'none'
  check(both || edge.label.trim(), at + '.label')
  check(!edge.endWords || edge.endWords.from || edge.endWords.to, at + '.endWords')
  if (edge.relation) {
    const end = from === 'none' ? to : from
    check(!both && edge.label === relationWords[end][edge.style], at + '.relation')
  }
  return edge
}

/**
 * Checks a still ER diagram, including fields below the ten shown in each table.
 *
 * @throws Invalid if a table or link is malformed or either drawing disagrees with it.
 */
export const erScene: SceneType = {
  rule: record({
    ...sceneFields(erLimits, tableGeometry('er'), 'er', table),
    type: oneOf('er'),
    edges: list(erLink, erLimits.links),
    accessible,
  }),
  check: checkDrawings,
}

/**
 * Checks classes, notes and lollipops against their links and both drawings.
 *
 * @throws Invalid if a part or link is malformed or either drawing disagrees with it.
 */
export const classScene: SceneType = {
  rule: record({
    ...sceneFields(classLimits, tableGeometry('class'), 'class', classPart),
    type: oneOf('class'),
    edges: list(classLink, classLimits.links),
    accessible,
  }),
  check(view) {
    const parts = new Map(view.nodes.map((part) => [part.id, part]))
    for (const [i, { id, shape, attached, group }] of view.nodes.entries()) {
      const at = '$.nodes[' + i + ']'
      if (shape === 'round')
        check(view.edges.filter(({ from, to }) => from === id || to === id).length === 1, at)
      if (!attached) continue
      const owner = parts.get(attached)
      check(owner?.shape === 'square' && owner.group === group, at + '.attached')
    }
    for (const [i, edge] of view.edges.entries()) {
      for (const side of sides) {
        const part = parts.get(edge[side])
        const at = '$.edges[' + i + '].'
        check(part && part.shape !== 'note', at + side)
        check(part.shape !== 'round' || edge.ends?.[side] === 'none', at + 'ends.' + side)
      }
    }
    checkDrawings(view)
  },
}
