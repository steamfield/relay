/** Writes down what a view means under a given spelling of its names, so a rename can be checked. */
import type { Authored } from '../contract.js'
import { segment } from '../paths.js'
import { isWritten, linkId } from '../links.js'
import type { ParsedView } from '../source/index.js'

/** How IDs and paths read after a rename. */
export interface Spelling {
  id(view: string, id: string): string
  path(path: string): string
}

/**
 * Names each group so it can be compared after a rename. A sequence box without a usable name has a number
 * for an ID. Renaming the participant it shares a name with gives it that name, which changes nothing drawn.
 */
function groupNames(view: ParsedView, id: (name: string) => string) {
  const parts = new Set(view.nodes.map((node) => id(node.id)))
  const labels = view.groups.map(({ label }) => label)
  const isUsable = (label: string) =>
    label && !parts.has(label) && labels.filter((other) => other === label).length === 1
  return new Map(
    view.groups.map((group, index) => {
      if (!group.generated || group.region) return [group.id, id(group.id)]
      if (view.type !== 'sequence') return [group.id, group.id]
      return [group.id, isUsable(group.label) ? group.label : 'box number ' + index]
    }),
  )
}

const written = ({ fill, line, text, swatch }: Authored) =>
  [fill?.color, line?.color, text?.color, swatch?.name]

/** A region or dot gets its ID from its enclosing state. Compare it by position when that state changes. */
function namesIn(view: ParsedView, spelling: Spelling) {
  const generated = new Map<string, string>()
  if (view.type === 'state') {
    for (const [i, group] of view.groups.entries())
      if (group.region) generated.set(group.id, '\0region' + i)
    for (const [i, node] of view.nodes.entries())
      if (node.mark === 'start' || node.mark === 'end') generated.set(node.id, '\0dot' + i)
  }
  return (name: string) => generated.get(name) ?? spelling.id(view.path, name)
}

/** Lists the author's colors with what each one is for. */
function colorsOf(
  { styles }: ParsedView,
  id: (name: string) => string,
  groups: Map<string, string>,
  links: Map<string, string>,
) {
  if (!styles) return
  const list = (colors: Map<string, Authored>, name: (id: string) => string | undefined) =>
    [...colors].map(([id, color]) => [name(id), written(color)])
  return {
    parts: list(styles.parts, id),
    groups: list(styles.groups, (group) => groups.get(group)),
    links: list(styles.links, (link) => links.get(link)),
    grounds: list(styles.grounds, (key) => key),
    legend: styles.legend.map(({ label, color }) => [label, written(color)]),
  }
}

/**
 * Writes down everything a view means, with its names spelled the given way, so two views can be compared.
 * A part's `inside` and an inner view's title follow from another view's `outside` and label. They're left
 * out, so a difference is found in the view that causes it.
 */
export function meaningOf(view: ParsedView, spelling: Spelling): string {
  const id = namesIn(view, spelling)
  const idOrNull = (name: string | null) => name && id(name)
  const groups = groupNames(view, id)
  const links = new Map(
    view.edges.map((edge) => {
      if (isWritten(edge.id)) return [edge.id, edge.id]
      // Keep the ordinal of a repeated link when either endpoint changes.
      const suffix = edge.id.slice(linkId(edge.from, edge.to).length)
      return [edge.id, linkId(id(edge.from), id(edge.to)) + suffix]
    }),
  )
  const steps = view.story?.steps.map((step) => ({
    ...step,
    // A caption made from messages has the names in it, and those are compared as names.
    caption: view.story?.automatic ? '' : step.caption,
    // Numeric object keys move to the front, so compare checkpoints in graph order.
    checkpoint: view.nodes.map(({ id: name }) => {
      const fact = step.checkpoint[name]
      return [id(name), { ...fact, owner: idOrNull(fact.owner) }]
    }),
    timed: step.timed.map((phase) => ({
      ...phase,
      transfers: phase.transfers.map((sent) => ({
        ...sent,
        from: id(sent.from),
        to: id(sent.to),
        key: links.get(sent.key)!,
      })),
      writes: phase.writes.map((write) =>
        write[1] === 'owner'
          ? [id(write[0]), 'owner', idOrNull(write[2])]
          : [id(write[0]), ...write.slice(1)],
      ),
    })),
  }))
  return JSON.stringify({
    path: spelling.path(view.path),
    title: view.path.includes('.') ? '' : view.title,
    summary: view.summary,
    direction: view.direction,
    nodes: view.nodes.map(({ range, labelRange, inside, ...node }) => ({
      ...node,
      id: id(node.id),
      // Without a label a part is drawn with its ID, and a copy with the name of its original.
      label: labelRange ? node.label : '',
      group: node.group && groups.get(node.group),
      attached: node.attached && id(node.attached),
      rows: node.rows.map(id),
      owners: node.owners.map(id),
      same: node.same && spelling.path(node.same),
    })),
    groups: view.groups.map(({ range, labelRange, inside, generated, ...group }) => {
      const usesId = view.type === 'state' ? !labelRange && !group.region : range.start === labelRange?.start
      return {
        ...group,
        id: groups.get(group.id),
        label: !generated && usesId ? id(group.label) : group.label,
        parent: group.parent && groups.get(group.parent),
        nodes: group.nodes.map(id),
      }
    }),
    edges: view.edges.map(({ range, labelRange, ...edge }) => ({
      ...edge,
      id: links.get(edge.id)!,
      from: id(edge.from),
      to: id(edge.to),
    })),
    plan: view.plan && {
      ...view.plan,
      tasks: view.plan.tasks.map(({ changes, ...task }) => ({ ...task, id: id(task.id) })),
    },
    // A target's displayed name can change with its ID. Compare the paths the author chose.
    requested: view.requested?.map(({ task, paths }) => ({
      task: id(task.id),
      paths: paths.map(({ segments }) => spelling.path(segments.map((name) => segment(name.id)).join('.'))),
    })),
    colors: colorsOf(view, id, groups, links),
    story: view.story && { ...view.story, steps },
  })
}
