import { failure, freeze, success, type Diagnostic, type Result } from '../contract.js'
import { compileDocument, type Block, type Document, type Host } from '../markdown/index.js'

/** The column a site gets unless it says otherwise. */
export const DEFAULT_WIDTH = 1088

export interface ValidationOptions {
  instanceId?: string
  plainFlowcharts?: boolean
  host?: Host
}
export interface PublishOptions extends ValidationOptions {
  strict?: boolean
  theme?: 'auto' | 'light' | 'dark'
  /** Column width in pixels that the wide drawing is composed for. 1088 by default. */
  width?: number
  signal?: AbortSignal
}

export interface Finding extends Diagnostic {
  document: string
  revision: string
  block?: number
  stage: 'markdown' | 'graph' | 'story' | 'view' | 'layout' | 'render'
}
export interface ValidationReport {
  version: 1
  document: string
  revision: string
  status: 'none' | 'valid' | 'invalid'
  valid: boolean
  message: string
  diagnostics: Finding[]
}

/** Keep untrusted option getters out of both validation and rendering. */
export function options(input: unknown, publish = false): Result<PublishOptions> {
  const invalid = (message: string, repair: string) => failure('E_INPUT', message, repair)
  try {
    if (
      !input ||
      typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))
    )
      return invalid('Invalid document options.', 'Pass a plain object.')
    const keys = ['instanceId', 'host', 'plainFlowcharts']
    if (publish) keys.push('signal', 'theme', 'strict', 'width')
    const copy = Object.create(null)
    for (const key of Reflect.ownKeys(input)) {
      const item = Object.getOwnPropertyDescriptor(input, key)
      if (typeof key !== 'string' || !keys.includes(key) || !item || !('value' in item))
        return invalid(
          'Unknown or computed option.',
          'Use plain data properties for ' + keys.join(', ') + '.',
        )
      copy[key] = item.value
    }
    const { instanceId, host, plainFlowcharts, strict, signal, theme, width } = copy
    if (
      instanceId !== undefined &&
      (typeof instanceId !== 'string' || !/^[A-Za-z][\w-]{0,89}$/.test(instanceId))
    )
      return invalid(
        'Invalid document ID.',
        'Start with a letter. Use up to 90 letters, digits, hyphens or underscores.',
      )
    if (host !== undefined && host !== 'remark' && host !== 'markdown-it')
      return invalid('Unknown Markdown host.', 'Choose remark or markdown-it.')
    if ([plainFlowcharts, strict].some((item) => item !== undefined && typeof item !== 'boolean'))
      return invalid('Invalid selection or build policy.', 'Use true or false for each flag.')
    if (signal !== undefined) {
      if (!(signal instanceof AbortSignal) || Object.hasOwn(signal, 'aborted'))
        return invalid('Invalid cancellation signal.', 'Pass an AbortController signal.')
      // Reject forged objects before scheduling a layout.
      Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'aborted')!.get!.call(signal)
    }
    if (theme !== undefined && !['dark', 'light', 'auto'].includes(theme))
      return invalid('Unknown figure theme.', 'Use dark, light or auto.')
    if (width !== undefined && (!Number.isInteger(width) || width < 480 || width > 1088))
      return invalid('Invalid column width.', 'Use a whole number of pixels from 480 to 1088.')
    return success(copy)
  } catch (cause) {
    return failure('E_INPUT', 'Cannot read document options.', 'Pass a plain data object.', { cause })
  }
}

export function analyze(markdown: unknown, opts: ValidationOptions) {
  return compileDocument(markdown, { host: opts.host, mode: opts.plainFlowcharts ? 'plain' : 'marker' })
}

/** A malformed closer is a clue only. Never generate an edit that could consume later prose. */
function delimiter(block: Block, markdown: string, original: Diagnostic) {
  const { start, line, column } = block.range
  const marker = block.marker
  const range = { start, end: start + marker.length, line, column, endColumn: column + marker.length }
  const row = block.mapping.find((m) => /^[ \t>]*(?:`{2,}|~{2,})\s*$/.test(markdown.slice(m.start, m.end)))
  const repair =
    'Close the block with ' + marker + ' on its own line, keeping the same quote or list indentation.'
  if (!row) return { ...original, range, repair, expected: [marker] }
  const match = /[`~]+/.exec(markdown.slice(row.start, row.end))!
  const pos = row.start + match.index
  const related = { start: pos, end: pos + match[0].length, line: row.line, column: match.index + 1 }
  return { ...original, range, repair, related, expected: [marker], actual: match[0] }
}

export function finding(
  doc: Document,
  id: string,
  diagnostic: Diagnostic,
  stage?: Finding['stage'],
): Finding {
  const { range } = diagnostic
  const index = range
    ? doc.blocks.findIndex((b) => range.start >= b.range.start && range.start <= b.range.end)
    : -1
  const block = doc.blocks[index]
  let item = diagnostic
  if (block && !block.closed && range?.start === block.range.start && diagnostic.code === 'E_SYNTAX') {
    item = delimiter(block, doc.markdown, diagnostic)
    stage = 'markdown'
  }
  const row = block?.mapping.find((m) => m.line === range?.line)
  const command = row && /^\s*%%@(\w+)/.exec(doc.markdown.slice(row.start + row.prefix.length, row.end))?.[1]
  const token = range && doc.markdown.slice(range.start, range.end)
  const actual = item.expected && !item.actual && token && /^[\w-]{1,80}$/.test(token) ? token : undefined
  const view = doc.roots.flatMap((root) => root.views).find((v) => v.range.start === block?.range.start)
  const path = view?.pathRange ? view.path : undefined
  return {
    ...item,
    ...(actual && { actual }),
    ...(index >= 0 && { block: index + 1 }),
    ...(path && !item.path && { path, pathRange: view?.pathRange }),
    stage: stage ?? (command === 'view' ? 'view' : command ? 'story' : 'graph'),
    document: id,
    revision: doc.revision,
  }
}

export function report(
  doc: Document,
  id: string,
  findings = doc.diagnostics.map((d) => finding(doc, id, d)),
): ValidationReport {
  const diagnostics = findings.map(({ cause, ...safe }) => safe)
  const valid = !diagnostics.some((item) => item.severity === 'error')
  const status = !valid ? 'invalid' : doc.roots.length ? 'valid' : 'none'
  const message =
    status === 'invalid'
      ? 'Review the marked errors before publishing.'
      : status === 'none'
        ? 'No Relay diagrams found. Use a mermaid fence with %%@relay 1 after the graph.'
        : 'All selected diagrams are valid.'
  return freeze({ version: 1, document: id, revision: doc.revision, valid, status, diagnostics, message })
}
