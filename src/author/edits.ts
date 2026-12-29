/** What every edit of a document shares: its result, how it's applied, and the errors that have to be fixed first. */
import { failure, success, type Result, type Span } from '../contract.js'
import type { Block, Document, Root } from '../markdown/index.js'
import { spelledPath } from '../paths.js'
import { isPath } from '../payload/check.js'
import type { ParsedView } from '../source/index.js'
import { outerSource } from '../source/mermaid/embeds.js'
import { refusal } from '../source/mermaid/ids.js'
import { isKeyword } from '../source/names.mjs'
import { namesRun } from './changes.js'

/** One replacement in the Markdown an edit started from. */
export interface Edit {
  range: Span
  text: string
}
/** A document after an edit. */
export interface Edited {
  /** The document with every edit applied. */
  markdown: string
  /** In source order, without overlaps. */
  edits: Edit[]
}

const DECLARES_ROOT = /^[ \t]*%%@view[ \t]+(?:"(?:[^"\\\n]|\\["\\])+"|[\w-]+)(?=\s|$)/m
const DECLARES_VIEW = /^[ \t]*%%@view(?=\s|$)/m

/** Returns the Markdown with every edit applied. They have to be in source order, without overlaps. */
export function applyEdits(markdown: string, edits: Edit[]): string {
  let copied = 0
  const pieces = edits.map(({ range, text }) => {
    const piece = markdown.slice(copied, range.start) + text
    copied = range.end
    return piece
  })
  return pieces.join('') + markdown.slice(copied)
}

/**
 * Returns the fences of a run, including the ones its `views` leave out. A fence that lost its view
 * declaration ends the run, but the views after it may still name parts of this one.
 */
export function fencesOf(document: Document, run: Root): Block[] {
  const [root] = run.views
  const first = document.blocks.findIndex((block) => block.range.start === root.fence.start)
  const following = run.index ? document.blocks.slice(first + 1) : []
  const end = following.findIndex((block) => !block.adjacent || DECLARES_ROOT.test(outerSource(block.body)))
  const touching = end < 0 ? following : following.slice(0, end)
  return [document.blocks[first], ...touching.filter((block) => DECLARES_VIEW.test(outerSource(block.body)))]
}

/** Returns the errors in a fence, also when it's an ordinary one whose errors are warnings. */
export const errorsIn = ({ diagnostics }: Document, { range }: { range: Span }) =>
  diagnostics.filter(
    (found) =>
      // A problem in an ordinary fence can be a warning, and it still leaves a view unread.
      found.code.startsWith('E_') &&
      found.range &&
      found.range.start >= range.start &&
      found.range.start < range.end,
  )

/** Returns the errors in a run of diagrams and in the plans that name its parts. An edit needs all of them read. */
export function errorsInRun(document: Document, run: Root) {
  // A failed plan may have no view or mentions left to inspect.
  const fences = new Set(fencesOf(document, run))
  return document.blocks.flatMap((block) => {
    const errors = errorsIn(document, block)
    return errors.length && (fences.has(block) || namesRun(block.body, run)) ? errors : []
  })
}

/** Says if a diagram has a fence of its own, outside any quote or list, so that another can follow it. */
export function standsAlone(document: Document, { marker, closed, range }: Block) {
  // A byte order mark takes the first column of the file, and nobody sees it.
  const first = document.markdown.startsWith('\uFEFF') && range.start === 1 ? 2 : 1
  return !!marker && closed && range.column === first
}

/** Returns the view an edit starts in, or the errors that keep its run, or the view itself, from being read. */
export function viewFor(document: Document, root: number, path: string): Result<{ run: Root; view: ParsedView }> {
  const run = document.roots[root]
  const view = run?.views.find((view) => view.path === path)
  const errors = run ? errorsInRun(document, run) : []
  // A diagram that couldn't be read leaves no view behind.
  if (!errors.length && !view) errors.push(...document.diagnostics.filter(({ code }) => code.startsWith('E_')))
  if (errors.length) return { ok: false, diagnostics: errors }
  if (view) return success({ run, view })
  return failure('E_REFERENCE', 'There is no view ' + (isPath(path) ? spelledPath(path) : path) + ' in this run.',
    'Choose a view from the document.', { range: run?.views[0].fence })
}

/** Returns the name, with the first free number after it when it's taken. */
export function freeName(base: string, taken: Set<string>) {
  let name = base
  for (let n = 2; taken.has(name); n++) name = base + n
  return name
}

const hyphenated = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Returns an ID for a new part from its name, one that Mermaid accepts and nothing in the view has. */
export function partId({ nodes, groups }: ParsedView, name: string) {
  const base = hyphenated(name) || 'part'
  // Mermaid reads an ID such as end-user as its own word end.
  const usable = isKeyword(base, 'node') || refusal(base) ? 'part-' + base : base
  return freeName(usable, new Set([...nodes, ...groups].map(({ id }) => id)))
}

/** Returns the path of a diagram that starts a run. An unnamed one gets a free name from its title, or `system`. */
export function rootName(document: Document, view: ParsedView) {
  if (view.pathRange) return view.path
  const taken = new Set(document.roots.map(({ path }) => path))
  const base = hyphenated(view.title) || 'system'
  return freeName(base, taken)
}
