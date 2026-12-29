/** Lists the Mermaid fences a document holds that Relay left undrawn, so nobody has to notice what's missing. */
import { mostFences, type Document } from './document.js'

/** One Mermaid fence without a drawing. */
export interface Skipped {
  /** Its place among the document's Mermaid fences, from 1, as in a finding's `block`. */
  block: number
  /** The line its fence starts on. */
  line: number
  /** The word its diagram starts with, or an empty string when there is none. */
  type: string
  reason: string
  repair?: string
}
/** What preparing the document found. A layout can fail after the source was read. */
type Findings = readonly { code: string; message: string; repair?: string; block?: number }[]

/** Why an ordinary fence without an error of its own has no drawing. */
const pastTheLimit = {
  reason: 'Relay reads the first ' + mostFences + ' ordinary Mermaid diagrams in a document, and this one comes later.',
  repair: 'Divide the document.',
}

/** Finds the first word after any front matter, directives and comments. */
function typeOf(body: string): string {
  const code = body
    .replace(/^\s*---[ \t]*\r?\n[\s\S]*?\n[ \t]*---[ \t]*(?:\r?\n|$)/, '')
    .replace(/%%\{[\s\S]*?\}%%/g, '')
    .replace(/^[ \t]*%%.*$/gm, '')
  return /[^\s:;{]+/.exec(code)?.[0] ?? ''
}

/**
 * Returns the fences Relay read as Mermaid and couldn't draw, in source order. A fence with an error isn't one of
 * them, because the error already stops the document. In `marker` mode an ordinary fence is left to another renderer.
 *
 * @param findings - What preparing the document found. Without it, a fence whose layout failed isn't listed.
 */
export function skippedIn({ blocks, diagnostics, mode }: Document, findings: Findings = []): Skipped[] {
  if (mode !== 'plain' && mode !== 'warn') return []
  return blocks.flatMap(({ range, body, disposition, lenient }, index) => {
    const at = { block: index + 1, line: range.line, type: typeOf(body) }
    const failed =
      findings.find(({ block, code }) => block === index + 1 && code.startsWith('E_')) ??
      diagnostics.find(
        (found) => found.code.startsWith('E_') && found.range &&
          found.range.start >= range.start && found.range.start < range.end,
      )
    if (disposition === 'preserve') return [{ ...at, reason: 'Relay doesn’t draw this type of diagram.' }]
    if (failed && (disposition === 'fallback' || (lenient && disposition === 'selected')))
      return [{ ...at, reason: failed.message, repair: failed.repair }]
    return lenient && disposition === 'fallback' ? [{ ...at, ...pastTheLimit }] : []
  })
}
