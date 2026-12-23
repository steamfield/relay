/** Rules shared by graph statements and Relay commands. */
export const id = '[A-Za-z][A-Za-z0-9_]*'
const idPattern = new RegExp('^' + id + '$')
const reserved = new Set(['end', 'subgraph', 'graph', 'flowchart', 'direction'])
/** Tells whether a word opens or closes a graph, so it can't name anything. */
export const isReserved = (word) => reserved.has(word)
/**
 * @throws A single diagnostic, retaining the original declaration when known.
 * @returns {never}
 */
export function fail(code, range, message, repair, related) {
  const diagnostic = { code, range, message, repair }
  if (related) diagnostic.related = related
  throw Object.assign(new Error(message), { diagnostic })
}

/** @throws A diagnostic for empty, formatted, or overlong text. */
export function plain(text, range, limit) {
  if (!text.trim() || /[<>\x00-\x1f\x7f]|&(?:#\w+|\w+);|#(?:\d+|\w+);|[*\x60]|__|~~/.test(text)) {
    fail('E_SYNTAX', range, 'Expected nonempty plain text.', 'Remove markup and control characters.')
  }
  if ([...text].length > limit)
    fail('E_LIMIT', range, 'Text exceeds ' + limit + ' code points.', 'Shorten the text.')
  return text.trim()
}

/** @throws A diagnostic for missing, invalid or reserved identifiers. */
export function identifier(value, range) {
  if (!idPattern.test(value) || isReserved(value)) {
    fail(
      'E_SYNTAX',
      range,
      'Invalid ID.',
      'Use letters, digits or underscores, starting with a letter, and avoid reserved words.',
    )
  }
  return value
}
