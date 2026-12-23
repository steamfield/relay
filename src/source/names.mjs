/** The rule for a part's ID, shared by the graph, the commands and rename. */
import { identifier, fail } from './syntax.mjs'
const keywords = {
  node: new Set(['style', 'linkStyle', 'class', 'classDef', 'interpolate', 'click', 'call', 'href']),
  group: new Set(['default', 'interpolate']),
}
/**
 * Accept the ID of a `node` or a `group`.
 * @throws A diagnostic with an unused replacement for a reserved keyword.
 */
export function graphId(value, range, kind, source) {
  const name = identifier(value, range)
  if (keywords[kind].has(name)) {
    const used = new Set(source.match(/[A-Za-z]\w*/g))
    let suggestion = name + '_id'
    for (let index = 2; used.has(suggestion); index++) suggestion = name + '_id' + index
    fail(
      'E_UNSUPPORTED',
      range,
      'Mermaid interprets this ID as syntax.',
      'Rename the ID and its references, for example to ' + suggestion + '. Keep the display label.',
    )
  }
  return name
}
