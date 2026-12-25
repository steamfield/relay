/** Turns the problems of an ordinary Mermaid fence into advice, because its author never asked for Relay. */
import type { Diagnostic } from '../contract.js'
import type { Block } from './document.js'

/** Returns the diagnostic as a warning when it's inside a lenient fence, and otherwise as it was. */
export function asAdvice(blocks: readonly Block[], diagnostic: Diagnostic): Diagnostic {
  const { range, severity } = diagnostic
  if (!range || severity !== 'error') return diagnostic
  const inside = blocks.find((block) => range.start >= block.range.start && range.start <= block.range.end)
  return inside?.lenient ? { ...diagnostic, severity: 'warning' } : diagnostic
}
