/** Check the placement inventory before building any engine objects. */
import type { View } from '../contract.js'
import { linkId } from '../links.js'
import { LayoutError } from './error.js'

function invalid(what: string): never {
  throw new LayoutError(
    'Invalid ' + what + ' for layout.',
    'Use a resolved Relay view and its measured state inventory.',
  )
}

function text(value: string, max: number) {
  return typeof value === 'string' && value.length <= 2 * max && [...value].length <= max
}

function id(value: string) {
  return typeof value === 'string' && /^[A-Za-z]\w*$/.test(value)
}

/** @throws {LayoutError} If the graph is malformed or exceeds the renderer bounds. */
export function validateGraph(view: View) {
  if (
    !view ||
    !Array.isArray(view.nodes) ||
    !view.nodes.length ||
    view.nodes.length > 24 ||
    !Array.isArray(view.groups) ||
    view.groups.length > 6 ||
    !Array.isArray(view.edges) ||
    view.edges.length > 40 ||
    !['LR', 'RL', 'TB', 'BT'].includes(view.direction)
  )
    invalid('graph')
  const ids = new Set(view.nodes.map((node) => node?.id))
  if (ids.size !== view.nodes.length) invalid('node IDs')
  for (const n of view.nodes) {
    if (
      !n ||
      !id(n.id) ||
      !text(n.label, 80) ||
      !n.label.trim() ||
      !text(n.subtitle, 40) ||
      !['square', 'round', 'cylinder', 'diamond'].includes(n.shape) ||
      !['service', 'gateway', 'worker', 'queue', 'client', 'host', 'external'].includes(n.kind) ||
      typeof n.status !== 'boolean' ||
      typeof n.outside !== 'boolean' ||
      !Number.isInteger(n.inside) ||
      n.inside < 0 ||
      n.inside > 24 ||
      !Array.isArray(n.rows) ||
      n.rows.length > 6 ||
      !n.rows.every((key) => ids.has(key)) ||
      !Array.isArray(n.owners) ||
      n.owners.length > 24 ||
      !n.owners.every((key) => ids.has(key)) ||
      !Array.isArray(n.details) ||
      n.details.length > 160 ||
      !n.details.every((detail) => text(detail, 40))
    )
      invalid('part')
  }
  const groups = new Set<string>()
  const members = new Set<string>()
  for (const group of view.groups) {
    if (
      !group ||
      !id(group.id) ||
      ids.has(group.id) ||
      groups.has(group.id) ||
      !text(group.label, 80) ||
      !group.label.trim() ||
      !Array.isArray(group.nodes) ||
      !group.nodes.length ||
      group.nodes.length > ids.size
    )
      invalid('group')
    groups.add(group.id)
    for (const member of group.nodes) {
      if (!ids.has(member) || members.has(member)) invalid('group membership')
      members.add(member)
    }
  }
  for (const n of view.nodes) {
    const parent = view.groups.find((group) => group.nodes.includes(n.id))
    if ((parent?.id ?? null) !== n.group) invalid('group membership')
  }
  const links = new Set<string>()
  const pairs = new Set<string>()
  for (const edge of view.edges) {
    if (
      !edge ||
      !text(edge.id, 32768) ||
      !edge.id.trim() ||
      !edge.id.isWellFormed() ||
      /\p{Cc}/u.test(edge.id) ||
      !ids.has(edge.from) ||
      !ids.has(edge.to) ||
      edge.from === edge.to ||
      !['solid', 'dotted'].includes(edge.style) ||
      !['normal', 'thick'].includes(edge.weight) ||
      typeof edge.heavy !== 'boolean' ||
      !text(edge.label, 40)
    )
      invalid('edge')
    links.add(edge.id)
    pairs.add(linkId(edge.from, edge.to))
  }
  if (links.size !== view.edges.length || pairs.size !== view.edges.length) invalid('duplicate edge')
}
