/** Parse a graph body separately from document-local view resolution. */
import {
  failure,
  success,
  freeze,
  type Diagnostic,
  type Span,
  type Part,
  type Group,
  type Edge,
  type Result,
  type View,
} from '../contract.js'
import { select, childDeclaration } from './selection.mjs'
export type Positioned<T> = T & { range: Span; labelRange?: Span }
/** A name in the source. The range covers its quotes. */
export interface NamedRange {
  id: string
  range: Span
}
export interface Action {
  name: string
  /** As written, except that an ID has no quotes and a path is stored the way `paths.ts` joins it. */
  args: string[]
  /** The IDs along the path of a `same`. */
  segments?: NamedRange[]
  range: Span
  argumentRanges: Span[]
}
/** One `%%@changes` as its author wrote it. Nothing outside the chart has been looked up. */
export interface Requested {
  task: NamedRange
  /** Each path with the IDs along it. The first ID is the name of a diagram. */
  paths: { segments: NamedRange[]; range: Span }[]
  /** The whole command. */
  range: Span
}
export interface ParsedView extends View {
  /** Where this view's own source is. */
  range: Span
  /** The whole fence around it. The same as `range`, unless the view is written inside another one. */
  fence: Span
  pathRange?: Span
  /** The IDs along the path, when the source declares one. */
  pathSegments?: NamedRange[]
  /** What the drawing leaves out of the source. */
  warnings: Diagnostic[]
  /** What an author might want to know that isn't a problem, one sentence each. */
  notes: string[]
  actions: Action[]
  /** What the tasks of a plan ask to be linked to, in source order. Left out for none, and never published. */
  requested?: Requested[]
  /** Every place the graph or a command names a node or group of this view, in source order. */
  mentions: NamedRange[]
  /** `same` is the path of the original when this part is borrowed from an earlier view. */
  nodes: (Positioned<Part> & { same?: string; generated?: true })[]
  /** `generated` marks an ID the author never wrote, which nothing else can name. */
  groups: (Positioned<Group> & { generated?: true; idRange?: Span })[]
  edges: Positioned<Edge>[]
}

const origin = Object.freeze({ start: 0, end: 0, line: 1, column: 1 })

/** Errors include the unambiguous interior declaration when its body is broken. */
export function parse(source: unknown): Result<ParsedView> {
  if (typeof source !== 'string' || !source.trim() || !source.isWellFormed())
    return failure('E_INPUT', 'Expected a graph string.', 'Provide a nonblank UTF-8 flowchart.', {
      range: origin,
    })
  if (source.length > 32768 || new TextEncoder().encode(source).length > 32768)
    return failure('E_LIMIT', 'Block exceeds 32 KiB.', 'Split the explanation.', { range: origin })
  // A lone CR becomes LF. The scanner already understands CRLF and retains both code units.
  const body = source.replace(/\r(?!\n)/g, '\n')
  const start = body.indexOf('\0')
  const before = body.slice(0, start)
  const control =
    start === -1
      ? undefined
      : { start, end: start + 1, line: before.split('\n').length, column: start - before.lastIndexOf('\n') }
  const block = {
    body,
    control,
    closed: true,
    range: { ...origin, end: body.length },
    locate: (span: Span) => span,
  }
  try {
    const selection = select(block, 'direct')
    if (selection?.view) {
      const view = selection.view as ParsedView
      // The group's position already covers its ID. A generated ID has no source range.
      for (const group of view.groups) if (!view.type && !group.generated) group.idRange = group.range
      return success(freeze(view))
    }
    return { ok: false, diagnostics: [{ ...selection?.problem, ...childDeclaration(block) }] }
  } catch (cause) {
    return failure('E_INTERNAL', 'Graph compilation failed.', 'Check the compiler error.', { cause })
  }
}

/** Strip editor-only positions, actions, mentions and origins when handing a resolved view to the renderer. */
export function toView(parsed: View): Result<View> {
  try {
    if (
      !parsed ||
      ![parsed.nodes, parsed.edges, parsed.groups].every(
        (items) => Array.isArray(items) && items.every((item) => item && typeof item === 'object'),
      ) ||
      !parsed.nodes.length ||
      !['LR', 'RL', 'TB', 'BT'].includes(parsed.direction) ||
      ![parsed.path, parsed.title, parsed.summary].every((v) => typeof v === 'string') ||
      !(parsed.story === null || Array.isArray(parsed.story?.steps))
    )
      return failure('E_INPUT', 'Expected a resolved view.', 'Use a successful parse or document result.')

    const { path, title, summary, direction, story } = parsed
    function strip<T>({
      range,
      labelRange,
      same,
      generated,
      idRange,
      ...visible
    }: T & { range?: Span; labelRange?: Span; same?: string; generated?: true; idRange?: Span }) {
      return visible as T
    }
    return success(
      freeze({
        path,
        title,
        summary,
        direction,
        ...(parsed.type && { type: parsed.type }),
        ...(parsed.plan && { plan: parsed.plan }),
        ...(parsed.picture && { picture: parsed.picture }),
        ...(parsed.sequence && { sequence: parsed.sequence }),
        ...(parsed.anyDirection && { anyDirection: parsed.anyDirection }),
        ...(parsed.accessible && { accessible: parsed.accessible }),
        ...(parsed.spacers && { spacers: parsed.spacers }),
        ...(parsed.styles && { styles: parsed.styles }),
        story,
        nodes: parsed.nodes.map(strip<Part>),
        groups: parsed.groups.map(strip<Group>),
        edges: parsed.edges.map(strip<Edge>),
      }),
    )
  } catch (cause) {
    return failure('E_INPUT', 'This view could not be read.', 'Recompile the original diagram.', { cause })
  }
}
