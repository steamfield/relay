/** Renames a part everywhere a document means it, or explains why that would change something else. */
import { failure, success, type Result, type Span } from '../contract.js'
import { compileDocument, type Document, type Root } from '../markdown/index.js'
import { generatedNameProblem } from '../markdown/views.mjs'
import { idsIn, join, parentOf, segment, spelledPath } from '../paths.js'
import { isPath } from '../payload/check.js'
import type { ParsedView } from '../source/index.js'
import { applyEdits, errorsIn, errorsInRun, type Edited } from './edits.js'
import { meaningOf, type Spelling } from './meaning.js'
import { checkMentions, mentionsIn, spellMention, type Mention, type PartName } from './mentions.js'

const AS_WRITTEN: Spelling = { id: (_, id) => id, path: (path) => path }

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

/** Says why the edited document can't stand, given the first view that no longer means the same. */
function changedView(
  document: Document,
  edited: Document,
  run: Root,
  view: ParsedView,
  next: string,
  range: Span,
) {
  const [problem] = errorsIn(edited, blockAfter(document, edited, view))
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

/** Edits in an earlier plan move the fences below it, but keep them in the same order. */
function blockAfter(document: Document, edited: Document, view: ParsedView) {
  const index = document.blocks.findIndex((block) => block.range.start === view.fence.start)
  return edited.blocks[index]
}

function verify(
  document: Document,
  run: Root,
  family: Mention[],
  next: string,
  markdown: string,
): Result<string> {
  const compiled = compileDocument(markdown, { host: document.host, mode: document.mode })
  if (!compiled.ok) return compiled
  const edited = compiled.value
  const spelling = spellingAfter(family, next)
  const hasEdit = ({ fence }: ParsedView) =>
    family.some(({ range }) => fence.start <= range.start && range.start < fence.end)
  // An error that was already there isn't about the new name.
  const hasNewError = (view: ParsedView) =>
    errorsIn(edited, blockAfter(document, edited, view)).length > errorsIn(document, { range: view.fence }).length
  // A collision here can also break paths in a plan earlier in the document.
  const others = document.roots.filter((root) => root !== run && root.views.some(hasEdit))
  for (const root of [run, ...others]) {
    const first = blockAfter(document, edited, root.views[0])
    const after = edited.roots.find(({ views }) => views[0].fence.start === first.range.start)
    const meanings = new Set(after?.views.map((view) => meaningOf(view, AS_WRITTEN)))
    const changed = root.views.find(
      (view) => !meanings.has(meaningOf(view, spelling)) || hasNewError(view),
    )
    if (changed) return changedView(document, edited, root, changed, next, family[0].range)
  }
  return success(markdown)
}

/**
 * Renames a part in every place that means it: links, commands, the paths of views inside it, the
 * views that draw it as a neighbor, `%%@same` and plans. Returns an error and no text when any other part
 * would change, when the new ID is taken or malformed, or when the run has an error in it.
 */
export function renamePart(document: Document, part: PartName, next: string): Result<Edited> {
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
  const errors = errorsInRun(document, run)
  if (errors.length) return { ok: false, diagnostics: errors }

  const mentions = mentionsIn(document, run)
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
  const verified = verify(document, run, family, next, applyEdits(markdown, edits))
  return verified.ok ? success({ markdown: verified.value, edits }) : verified
}
