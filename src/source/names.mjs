/** The rule for a part's ID, shared by the graph, the commands and rename. */
import { fail, isReserved } from './syntax.mjs'
import { refusal } from './mermaid/ids.js'
const keywords = {
  node: new Set(['style', 'linkStyle', 'class', 'classDef', 'interpolate', 'click', 'call', 'href']),
  group: new Set(['default', 'interpolate']),
}
/** Tells whether Mermaid reads this word as syntax where the ID of a `node` or a `group` goes. */
export const isKeyword = (word, kind) => keywords[kind].has(word)

/**
 * Accept the ID of a `node` or a `group`.
 * @throws A diagnostic with Mermaid's reason, or with an unused replacement for a reserved keyword.
 */
export function graphId(value, range, kind, source) {
  if (isKeyword(value, kind)) {
    const used = new Set(source.match(/[A-Za-z]\w*/g))
    let suggestion = value + '_id'
    for (let index = 2; used.has(suggestion); index++) suggestion = value + '_id' + index
    fail(
      'E_UNSUPPORTED',
      range,
      'Mermaid interprets this ID as syntax.',
      'Rename the ID and its references, for example to ' + suggestion + '. Keep the display label.',
    )
  }
  // Mermaid checks an ID as a part's. A group can also have a name that is a keyword only for a part.
  const allowed = kind === 'group' && isKeyword(value, 'node')
  const reason = !value || isReserved(value) ? 'Invalid ID.' : allowed ? undefined : refusal(value)
  if (reason)
    fail(
      'E_SYNTAX',
      range,
      reason,
      'Start with a letter or a digit, leave out spaces, brackets and arrows, and avoid reserved words.',
    )
  return value
}
