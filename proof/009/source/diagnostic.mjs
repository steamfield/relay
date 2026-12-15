/** Map recoverable problems and strict failures to one public shape. */
import { SourceError } from '../contract.mjs'

/** Attach the original Markdown coordinates to a compiler issue. */
export function issue(code, message, repair, range = { start: 0, end: 0, line: 1, column: 1 }, related) {
  const { line, column } = range
  return { code, severity: 'error', message, repair, line, column, range, ...(related && { related }) }
}

/** @throws {SourceError} For strict or whole-document failures. */
export function reject(problem) {
  const { message, repair, line, column } = problem
  const error = new SourceError(message, repair, line, column)
  error.diagnostic = problem
  throw error
}
