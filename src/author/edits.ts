/** What every edit of a document shares: its result, how it's applied, and the errors that have to be fixed first. */
import type { Span } from '../contract.js'
import type { Block, Document, Root } from '../markdown/index.js'
import { outerSource } from '../source/mermaid/embeds.js'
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
