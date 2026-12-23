/** Read one directed chain. Lookup tables keep bare IDs separate from declarations. */
import { id, identifier, plain, fail } from './syntax.mjs'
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
const connectors = {
  '-->': ['solid', 'normal'],
  '-.->': ['dotted', 'normal'],
  '==>': ['solid', 'thick'],
}

/** @throws A positioned diagnostic on ambiguous IDs, shapes or connectors. */
export function scanChain(row, range, group, { nodes, groups, links, edges, mentions, source }) {
  let cursor = 0
  const node = () => {
    const start = cursor
    const match = new RegExp('^' + id).exec(row.slice(start))
    if (!match) fail('E_SYNTAX', range(start), 'Expected a node ID.', 'Declare or reference a node.')
    const idRange = range(start, match[0].length)
    const name = graphId(match[0], idRange, 'node', source)
    mentions.push({ id: name, range: idRange })
    cursor += name.length
    const delimited = [
      ['["', '"]', 'square'],
      ['[(', ')]', 'cylinder'],
      ['[', ']', 'square'],
      ['(', ')', 'round'],
      ['{', '}', 'diamond'],
    ].find(([open]) => row.startsWith(open, cursor))
    if (/^(?:@\{|\[\[|\(\(|\[\s*[/\\]|\{\{|\[\s*&)/.test(row.slice(cursor))) {
      fail(
        'E_UNSUPPORTED',
        range(cursor),
        'Mermaid node shape or attributes are outside the subset.',
        'Use a documented node shape.',
      )
    }
    let label = name
    let shape = 'square'
    let labelRange
    if (delimited) {
      const [open, close, type] = delimited
      const labelStart = cursor + open.length
      const end = row.indexOf(close, labelStart)
      if (end < 0) fail('E_SYNTAX', range(cursor), 'Unclosed node label.', 'Close the label with ' + close + '.')
      const content = row.slice(labelStart, end)
      labelRange = range(labelStart, content.length)
      if ((open === '["' ? /["\x60]/ : /[\[\]{}()|"\x60]/).test(content)) {
        fail(
          'E_SYNTAX',
          labelRange,
          'Unexpected delimiter in label.',
          'Use a quoted rectangular label for brackets.',
        )
      }
      label = plain(content, labelRange, 80)
      shape = type
      cursor = end + close.length
    }
    if (groups.has(name))
      fail('E_REFERENCE', idRange, 'Group used as a node.', 'Connect to a member of the group.')
    const previous = nodes.get(name)
    if (previous && group && previous.group !== group.id) {
      fail(
        'E_CONFLICT',
        idRange,
        'Node already occurs outside this group.',
        'Declare group members first and in one group.',
        previous.idRange,
      )
    }
    if (labelRange && previous?.labelRange) {
      fail(
        'E_CONFLICT',
        idRange,
        'Node already has an explicit declaration.',
        'Keep one explicit declaration.',
        previous.idRange,
      )
    }
    if (!previous && group) group.nodes.push(name)
    if (!previous || labelRange) {
      nodes.set(name, {
        id: name,
        label,
        shape,
        group: group?.id ?? previous?.group ?? null,
        idRange,
        labelRange,
        range: range(start, cursor - start),
      })
    }
    if (nodes.size > 24) fail('E_LIMIT', idRange, 'Too many nodes.', 'Split the explanation.')
    return name
  }

  let from = node()
  while (cursor < row.length) {
    const rest = row.slice(cursor)
    const wire = /^[ \t]+(-->|-\.->|==>)(?:\|([^|]*)\|)?[ \t]+/.exec(rest)
    if (!wire) {
      if (/^[ \t]*(?:-->|==>|-\.->)(?:\|[^|]*\|)?[ \t]*[A-Za-z]/.test(rest)) {
        fail('E_UNSUPPORTED', range(cursor), 'Use spaces around connectors.', 'Write a --> b.')
      }
      const unsupported = /^[ \t]*(?::::[a-zA-Z_]|[&;]|---|--[ \t]|<--|==[ \t]|~~~|[A-Za-z]\w*@)/.test(rest)
      fail(
        unsupported ? 'E_UNSUPPORTED' : 'E_SYNTAX',
        range(cursor),
        'Expected a spaced directed connector.',
        'Use a --> b, a -.-> b or a ==> b.',
      )
    }
    const label = wire[2]
    const wireStart = cursor + wire[0].indexOf(wire[1])
    const wireRange = range(wireStart, wire[1].length + (label === undefined ? 0 : label.length + 2))
    const labelRange = label === undefined ? undefined : range(wireStart + wire[1].length + 1, label.length)
    if (labelRange && label.includes('"'))
      fail(
        'E_UNSUPPORTED',
        labelRange,
        'Quoted edge labels are outside the portable subset.',
        'Use a plain label such as |lookup|.',
      )
    if (labelRange && /[\[\]{}()"]/.test(label))
      fail('E_SYNTAX', labelRange, 'Unexpected delimiter in link label.', 'Use a plain link label.')
    cursor += wire[0].length
    const to = node()
    const key = from + '>' + to
    if (from === to || links.has(key))
      fail(
        'E_CONFLICT',
        wireRange,
        'Self-link or duplicate directed link.',
        'Connect different nodes once per direction.',
        links.get(key),
      )
    links.set(key, wireRange)
    const [style, weight] = connectors[wire[1]]
    edges.push({
      from,
      to,
      style,
      weight,
      label: labelRange ? plain(label, labelRange, 40) : '',
      range: wireRange,
      labelRange,
    })
    if (edges.length > 40) fail('E_LIMIT', wireRange, 'Too many links.', 'Split the explanation.')
    from = to
  }
}
