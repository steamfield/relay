/** Renames a part everywhere a document means it, or explains why that would change something else. */
import { failure, success, type Authored, type Result, type Span } from '../contract.js'
import { compileDocument, type Block, type Document, type Root } from '../markdown/index.js'
import { outerSource } from '../source/mermaid/embeds.js'
import { generatedNameProblem } from '../markdown/views.mjs'
import { idsIn, join, parentOf, segment, spelledPath } from '../paths.js'
import { isPath } from '../payload/check.js'
import { isWritten, linkId } from '../links.js'
import type { ParsedView } from '../source/index.js'
import { checkMentions, mentionsIn, spellMention, type Mention, type PartName } from './mentions.js'

/** One replacement in the Markdown a rename started from. */
export interface Edit {
  range: Span
  text: string
}
/** A finished rename. */
export interface Rename {
  /** The document with every edit applied. */
  markdown: string
  /** In source order, without overlaps. */
  edits: Edit[]
}
/** How IDs and paths read after a rename. */
interface Spelling {
  id(view: string, id: string): string
  path(path: string): string
}

const AS_WRITTEN: Spelling = { id: (_, id) => id, path: (path) => path }
const DECLARES_ROOT = /^[ \t]*%%@view[ \t]+(?:"(?:[^"\\\n]|\\["\\])+"|[\w-]+)(?=\s|$)/m
const DECLARES_VIEW = /^[ \t]*%%@view(?=\s|$)/m

/**
 * Returns the fences of a run, including the ones its `views` leave out. A fence that lost its view
 * declaration ends the run, but the views after it may still name parts of this one.
 */
function fencesOf(document: Document, run: Root): Block[] {
  const [root] = run.views
  const first = document.blocks.findIndex((block) => block.range.start === root.fence.start)
  const following = run.index ? document.blocks.slice(first + 1) : []
  const end = following.findIndex((block) => !block.adjacent || DECLARES_ROOT.test(outerSource(block.body)))
  const touching = end < 0 ? following : following.slice(0, end)
  return [document.blocks[first], ...touching.filter((block) => DECLARES_VIEW.test(outerSource(block.body)))]
}

const errorsIn = ({ diagnostics }: Document, { range }: { range: Span }) =>
  diagnostics.filter(
    (found) =>
      found.severity === 'error' &&
      found.range &&
      found.range.start >= range.start &&
      found.range.start < range.end,
  )

const holderOf = (view: ParsedView | undefined, id: string) =>
  view && [...view.nodes, ...view.groups].find((item) => item.id === id)

function spellingAfter(family: Mention[], next: string): Spelling {
  const renamed = new Set(family.map(({ view, id }) => join(view, id)))
  return {
    id: (view, id) => (renamed.has(join(view, id)) ? next : id),
    path(path) {
      const [root, ...parts] = idsIn(path)
      let original = segment(root)
      let edited = original
      for (const id of parts) {
        original = join(original, id)
        edited = join(edited, renamed.has(original) ? next : id)
      }
      return edited
    },
  }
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
function meaningOf(view: ParsedView, spelling: Spelling): string {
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
    colors: colorsOf(view, id, groups, links),
    story: view.story && { ...view.story, steps },
  })
}

function applied(markdown: string, edits: Edit[]): string {
  let copied = 0
  const pieces = edits.map(({ range, text }) => {
    const piece = markdown.slice(copied, range.start) + text
    copied = range.end
    return piece
  })
  return pieces.join('') + markdown.slice(copied)
}

/** Compiles the way the run was compiled. Only a diagram without Relay commands depends on the mode. */
function recompile(document: Document, markdown: string) {
  const { host, blocks } = document
  if (!blocks[0].marker) return compileDocument(markdown, { host, mode: 'direct' })
  // Plain figures before an unnamed run count towards its generated address.
  const plain = document.roots.some((root) => !root.views[0].actions.length)
  return compileDocument(markdown, { host, mode: plain ? 'plain' : 'marker' })
}

/** Says why the edited document can't stand, given the first view that no longer means the same. */
function changedView(
  document: Document,
  edited: Document,
  run: Root,
  view: ParsedView,
  next: string,
  range: Span,
) {
  const block = document.blocks.findIndex((candidate) => candidate.range.start === view.fence.start)
  const [problem] = errorsIn(edited, edited.blocks[block])
  if (problem?.code === 'E_LIMIT') return failure(problem.code, problem.message, problem.repair, { range })
  const parent = run.views.find(({ path }) => path === parentOf(view.path))
  const holder = holderOf(view, next) ?? holderOf(parent, next)
  return failure(
    'E_CONFLICT',
    `The ID ${next} already means ${holder ? 'another part' : 'something else'} in or around ${spelledPath(view.path)}.`,
    'Choose an ID that neither this view nor the one around it uses.',
    { range, related: holder?.range },
  )
}

function verify(
  document: Document,
  run: Root,
  family: Mention[],
  next: string,
  markdown: string,
): Result<string> {
  const compiled = recompile(document, markdown)
  if (!compiled.ok) return compiled
  const edited = compiled.value
  // Every edit is inside the run's fences, so the run still starts where it did.
  const after = edited.roots.find(({ views }) => views[0].fence.start === run.views[0].fence.start)
  const meanings = new Set(after?.views.map((view) => meaningOf(view, AS_WRITTEN)))
  const spelling = spellingAfter(family, next)
  const changed = run.views.find((view) => !meanings.has(meaningOf(view, spelling)))
  return changed ? changedView(document, edited, run, changed, next, family[0].range) : success(markdown)
}

/**
 * Renames a part in every place that means it: links, commands, the paths of views inside it, the
 * views that draw it as a neighbor, and `%%@same`. Returns an error and no text when any other part
 * would change, when the new ID is taken or malformed, or when the run has an error in it.
 */
export function renamePart(document: Document, part: PartName, next: string): Result<Rename> {
  if (!part)
    return failure(
      'E_INPUT',
      'Expected the name of a part.',
      'Pass a run index, a view path and an ID, as partAt gives.',
    )
  const { markdown } = document
  const unknown = () =>
    failure(
      'E_REFERENCE',
      `There is no part ${part.id} in ${isPath(part.view) ? spelledPath(part.view) : part.view}.`,
      'Choose a node or a named group of a view.',
    )
  const run = document.roots[part.root]
  if (!run) return unknown()
  const errors = fencesOf(document, run).flatMap((fence) => errorsIn(document, fence))
  if (errors.length) return { ok: false, diagnostics: errors }

  const mentions = mentionsIn(run)
  const view = run.views.find(({ path }) => path === part.view)
  const target = holderOf(view, part.id)
  if (target && ('nodes' in target ? target.region : target.mark || target.attached))
    return failure('E_REFERENCE', 'Only a state can be renamed.', 'Choose a state or composite state.', {
      range: target.range,
    })
  const generated = view?.groups.find((group) => group.id === part.id && group.generated)
  if (generated) {
    const { message, repair } = generatedNameProblem(view)
    return failure('E_REFERENCE', message, repair, { range: generated.range })
  }
  const asked = mentions.find((mention) => mention.view === part.view && mention.id === part.id)
  if (!view || !asked) return unknown()
  if (next === part.id) return success({ markdown, edits: [] })

  const family = mentions.filter((mention) => mention.part === asked.part)
  const refused = checkMentions(document, run, family, next)
  if (refused) return refused
  const edits = family.map((mention) => ({
    range: mention.range,
    text: spellMention(markdown, mention, next),
  }))
  const verified = verify(document, run, family, next, applied(markdown, edits))
  return verified.ok ? success({ markdown: verified.value, edits }) : verified
}
