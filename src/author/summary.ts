/** Checks a Markdown document and sums up what Relay drew, for an author who can't see it. */
import type { Skipped } from '../markdown/index.js'
import { success, type Diagram, type PictureKind, type Result } from '../contract.js'
import type { Fit } from '../layout/fit.js'
import { contentsOf, isOwnPart } from '../parts.js'
import { prepareDocument, type PreparedView, type Publication } from '../publish/prepare.js'
import { DEFAULT_WIDTH, type Finding, type PublishOptions } from '../publish/checks.js'
import { windowFor } from '../render/window.js'

/** The widest drawing that fits a phone inside its page margins. */
const PHONE_WIDTH = 328

/** The size of a drawing, in CSS pixels, without its legend. */
export interface DrawnSize {
  width: number
  height: number
}
/** One view: where it is, what it holds, and how its drawings fit. */
export interface ViewSummary {
  path: string
  title: string
  /** Where its source starts. */
  line: number
  /** The parts that belong to this view. A part drawn here that lives elsewhere isn't one of them. */
  parts: number
  /** How to name the parts when they are states, tables, classes or tasks. A picture has none to name. */
  type?: 'state' | 'er' | 'class' | 'gantt' | 'picture'
  /** Only on a picture. */
  picture?: PictureKind
  /** Only a sequence has messages. */
  messages?: number
  wide: DrawnSize
  fit: Fit
  phone: DrawnSize & { scrolls: boolean }
  /** What its author might want to know that isn't a problem. Left out when there is nothing. */
  notes?: string[]
}
/** What Relay drew for a whole document, and what it found wrong. */
export interface Summary {
  version: 1
  /** The column width, in pixels, that the wide drawings were composed for. */
  column: number
  /** The available width on a phone, in CSS pixels. */
  phoneWidth: typeof PHONE_WIDTH
  /** False when the document has an error, or no Relay diagram at all. */
  valid: boolean
  message: string
  /** Each inner list is one connected set of views, outermost first. */
  diagrams: ViewSummary[][]
  /** Parts in all views, each counted where it belongs. */
  parts: number
  /** The Mermaid fences without a drawing, in source order. */
  skipped: Skipped[]
  findings: Omit<Finding, 'cause' | 'document' | 'revision'>[]
}

function sizeOf(scene: Diagram, layout: 'wide' | 'compact'): DrawnSize {
  const geometry = scene.layouts[layout]
  return { width: Math.ceil(windowFor(scene, geometry).width), height: Math.ceil(geometry.height) }
}

/** Sums up one drawn view. */
export function summarizeView({ scene, range, fit, notes }: PreparedView): ViewSummary {
  const phone = sizeOf(scene, 'compact')
  return {
    path: scene.path,
    title: scene.title,
    line: range.line,
    // The one part of a picture is made by Relay, so it isn't one of the author's.
    parts: scene.picture ? 0 : scene.nodes.filter((node) => isOwnPart(node) && !node.self).length,
    ...(scene.type && scene.type !== 'sequence' && { type: scene.type }),
    ...(scene.picture && { picture: scene.picture.kind }),
    ...(scene.type === 'sequence' && { messages: contentsOf(scene).count }),
    wide: sizeOf(scene, 'wide'),
    fit,
    phone: { ...phone, scrolls: phone.width > PHONE_WIDTH },
    ...(notes.length && { notes }),
  }
}

/** Counts the parts of every view, each where it belongs. */
export const partsIn = (diagrams: ViewSummary[][]) =>
  diagrams.flat().reduce((total, view) => total + view.parts, 0)

/** Sums up a document that has already been prepared. */
export function summarize({ width, roots, skipped, report }: Publication): Summary {
  const diagrams = roots.map((root) => root.views.map(summarizeView))
  return {
    version: 1,
    column: width,
    phoneWidth: PHONE_WIDTH,
    valid: report.status === 'valid',
    message: report.message,
    diagrams,
    parts: partsIn(diagrams),
    skipped,
    findings: report.diagnostics.map(({ document, revision, ...finding }) => finding),
  }
}

/**
 * Prepares every Relay diagram in a document and sums it up. A document with errors still succeeds,
 * with the errors among its findings. Only input that can't be read as a document fails.
 *
 * @param settings - `plain: 'warn'` checks ordinary Mermaid fences too, with only warnings for what's wrong in them.
 */
export async function checkMarkdown(
  markdown: string,
  column = DEFAULT_WIDTH,
  { plain }: Pick<PublishOptions, 'plain'> = {},
): Promise<Result<Summary>> {
  const prepared = await prepareDocument(markdown, { width: column, ...(plain !== undefined && { plain }) })
  return prepared.ok ? success(summarize(prepared.value)) : prepared
}
