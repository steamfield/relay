/** Map recoverable problems and strict failures to one public shape. */

/** Attach the original Markdown coordinates to a compiler issue. */
export function issue(code, message, repair, range = { start: 0, end: 0, line: 1, column: 1 }, related) {
  const { line, column } = range
  return { code, severity: 'error', message, repair, line, column, range, ...(related && { related }) }
}
