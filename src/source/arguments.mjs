/** Tokenize one command and bind validators to its original argument spans. */
import { plain, fail } from './syntax.mjs'
import { readPath, segment, spelledId } from '../paths.js'
const commands = new Set('relay view summary kind subtitle rows same poster step send then owner state'.split(' '))
const allowed = {
  kind: ['service', 'client', 'worker', 'queue', 'host', 'gateway', 'external'],
  state: ['idle', 'running', 'waiting', 'done', 'failed'],
  send: ['attention', 'blocked'],
}

/** Keep the machine-readable choices alongside the human repair. */
function rejectChoice(code, range, message, repair, expected) {
  throw Object.assign(new Error(message), { diagnostic: { code, range, message, repair, expected } })
}

/** @throws Diagnostic on an unknown command, missing marker or malformed token. */
export function argumentsFor(row, name, range, span, nodes, version, mentions) {
  const syntax = (repair) => fail('E_SYNTAX', range, 'Malformed or misplaced ' + name + ' command.', repair)
  if (!commands.has(name))
    fail('E_UNSUPPORTED', span(3, name.length), 'Unknown Relay command.', 'Use a documented Relay command.')
  if (name !== 'relay' && version === undefined) syntax('Put %%@relay 1 before Relay commands.')
  const args = []
  let cursor = 3 + name.length
  while (cursor < row.length) {
    const arg = /^[ \t]+((?:"(?:[^"\\]|\\["\\])*"|[^" \t])+)(?=[ \t]|$)/.exec(row.slice(cursor))
    if (!arg) {
      const badStart = cursor + /^[ \t]*/.exec(row.slice(cursor))[0].length
      fail(
        'E_SYNTAX',
        span(badStart, row.length - badStart),
        'Malformed command argument.',
        'Use double quotes and escape only quotes and backslashes.',
      )
    }
    const text = arg[1]
    const at = cursor + arg[0].length - text.length
    args.push({ text, at, range: span(at, text.length) })
    cursor += arg[0].length
  }
  const count = (min, max = min) => {
    if (args.length < min || args.length > max) syntax('Check the number and order of arguments.')
  }
  const value = (index) => args[index]?.text
  const token = (index) => args[index]?.range ?? range
  const quoted = (index, limit) => {
    const raw = value(index)
    if (!/^"(?:[^"\\]|\\["\\])*"$/.test(raw ?? '')) syntax('Use a double-quoted string.')
    return plain(raw.slice(1, -1).replace(/\\(["\\])/g, '$1'), token(index), limit)
  }
  // Reads an ID or a path, and keeps the action's argument as the value it stands for.
  const names = (index) => {
    const written = value(index) ?? ''
    const found = readPath(written)
    if (!found)
      fail(
        'E_SYNTAX',
        token(index),
        'Invalid ID.',
        'Use letters, digits, underscores and hyphens, or put the ID in double quotes, such as "api.v2".',
      )
    action.args[index] = found.map(({ id }) => segment(id)).join('.')
    return found.map(({ id, start, end }) => ({ id, range: span(args[index].at + start, end - start) }))
  }
  const ref = (index) => {
    const [{ id: name }, ...more] = names(index)
    if (more.length) fail('E_SYNTAX', token(index), 'Invalid ID.', 'Name one part, without a path.')
    action.args[index] = name
    if (!nodes.has(name))
      rejectChoice(
        'E_REFERENCE',
        token(index),
        'Unknown node ' + name + '.',
        'Use one of: ' + [...nodes.keys()].map(spelledId).join(', ') + '.',
        [...nodes.keys()].map(spelledId),
      )
    mentions.push({ id: name, range: token(index) })
    return name
  }
  const enumValue = (index) => {
    if (!allowed[name].includes(value(index))) {
      if (value(index)?.startsWith('"')) syntax('Use an unquoted value.')
      rejectChoice(
        'E_UNSUPPORTED',
        token(index),
        'Unsupported ' + name + ' value.',
        'Choose ' + allowed[name].join(', ') + '.',
        [...allowed[name]],
      )
    }
  }
  const unique = (map, key, at = range) => {
    const previous = map.get(key)
    if (previous)
      fail(
        'E_CONFLICT',
        at,
        'Duplicate ' + name + '.',
        'Keep one declaration or write per phase.',
        previous.range ?? previous,
      )
  }
  const newPhase = () => ({ range, sends: new Map(), states: new Map(), owners: new Map() })
  const action = { name, args: args.map((arg) => arg.text), range, argumentRanges: args.map((arg) => arg.range) }
  return { syntax, count, value, token, quoted, ref, names, enumValue, unique, newPhase, action }
}
