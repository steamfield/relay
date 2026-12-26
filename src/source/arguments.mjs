/** Tokenize one command and bind validators to its original argument spans. */
import { unknownTask } from './gantt/problems.js'
import { plain, fail } from './syntax.mjs'
import { encoded, isWritten } from '../links.js'
import { readPath, segment, spelledId, spelledPath } from '../paths.js'
/** Every command of the language. `take` is only for a sequence, and `changes` only for a Gantt chart. */
export const commands = new Set('relay view summary legend kind subtitle rows same poster step send then owner state take changes'.split(' '))
/** The fixed choices a command accepts. */
export const allowed = {
  kind: ['service', 'client', 'worker', 'queue', 'host', 'gateway', 'external'],
  state: ['idle', 'running', 'waiting', 'done', 'failed'],
  send: ['attention', 'blocked'],
}

/**
 * Stops at a token that has to be one of a few, which an editor can offer.
 * @throws A diagnostic with the choices beside its repair.
 * @returns {never}
 */
export function rejectChoice(code, range, message, repair, expected) {
  throw Object.assign(new Error(message), { diagnostic: { code, range, message, repair, expected } })
}

/** Spells a path that needs quotes. One with quotes of its own could mean several things, so it gives none. */
function respelled(written) {
  if (!written || written.includes('"')) return undefined
  const names = written.split('.')
  return names.every(Boolean) ? names.map(spelledId).join('.') : undefined
}

/** Spells one ID that needs quotes, dots and all. */
const oneSpelled = (written) => (written && !written.includes('"') ? spelledId(written) : undefined)

/** @throws A diagnostic at a name that isn't a command. */
export function refuseUnknown(name, span, sequence, plan = false) {
  if (name === 'changes') {
    if (plan) return
    fail('E_UNSUPPORTED', span(3, name.length),
      'Only a task in a Gantt chart can say what it changes.', 'Remove this command.')
  }
  if (!commands.has(name) || (name === 'take' && !sequence))
    fail('E_UNSUPPORTED', span(3, name.length), 'Unknown Relay command.', 'Use a documented Relay command.')
}

/** @throws Diagnostic on an unknown command, missing marker or malformed token. */
export function argumentsFor(row, name, range, span, nodes, version, mentions, sequence = false, idRepair) {
  const syntax = (repair) => fail('E_SYNTAX', range, 'Malformed or misplaced ' + name + ' command.', repair)
  refuseUnknown(name, span, sequence, !!idRepair)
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
  const string = (index) => {
    const raw = value(index)
    if (!/^"(?:[^"\\]|\\["\\])*"$/.test(raw ?? '')) syntax('Use a double-quoted string.')
    return raw.slice(1, -1).replace(/\\(["\\])/g, '$1')
  }
  const quoted = (index, limit) => plain(string(index), token(index), limit)
  // Reads an ID or a path, and keeps the action's argument as the value it stands for.
  const names = (index, spell = respelled) => {
    const written = value(index) ?? ''
    const found = readPath(written)
    if (!found) {
      if (/\p{Cc}/u.test(written))
        fail('E_SYNTAX', token(index), 'An ID can’t hold a control character.', 'Remove the tab or other control character.')
      const spelled = spell(written)
      fail(
        'E_SYNTAX',
        token(index),
        'Invalid ID.',
        spelled
          ? 'Put an ID with other characters in double quotes: ' + spelled + '.'
          : 'Use letters, digits, underscores and hyphens, or put the ID in double quotes, such as "api.v2".',
      )
    }
    action.args[index] = found.map(({ id }) => segment(id)).join('.')
    return found.map(({ id, start, end }) => ({ id, range: span(args[index].at + start, end - start) }))
  }
  const ref = (index, plan = false) => {
    const [{ id: name }, ...more] = names(index, oneSpelled)
    if (more.length) {
      const dotted = value(index)
      const repair = nodes.has(dotted)
        ? 'Put an ID with other characters in double quotes: ' + spelledId(dotted) + '.'
        : 'Name one part, without a path.'
      fail('E_SYNTAX', token(index), 'Invalid ID.', repair)
    }
    action.args[index] = name
    if (plan && !nodes.has(name)) {
      const repair = action.name === 'changes' && value(index).startsWith('"') && idRepair(name)
      if (repair) fail('E_REFERENCE', token(index), 'This task has no ID.', repair)
      unknownTask(token(index), name, [...nodes.keys()])
    }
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
  // Reads one end of a send in a state diagram, where a path such as Shipping.start names a mark.
  const stateEnd = (index, ends) => {
    const path = names(index)
    const id = ends.get(action.args[index])
    if (id === undefined) {
      const choices = [...ends.keys()].map(spelledPath)
      const repair = 'Use one of: ' + choices.join(', ') + '.'
      rejectChoice('E_REFERENCE', token(index), 'Unknown state ' + value(index) + '.', repair, choices)
    }
    // A mark is named after the composite state around it, so that is the name a rename has to find.
    if (path.length > 1) mentions.push(path[0])
    else if (path[0].id === id) {
      action.args[index] = id
      mentions.push(path[0])
    }
    return id
  }
  // Picks the link a send names after `via`, by the ID its author gave it.
  const namedLink = (index, between, repair) => {
    const written = value(index) ?? ''
    const [name, ...more] = readPath(written) ?? []
    if (!name || more.length) {
      const spelled = oneSpelled(written) ?? 'e1'
      fail('E_SYNTAX', token(index), 'Expected the ID of a link.', 'Name the link after via, as in via ' + spelled + '.')
    }
    action.args[index] = name.id
    const named = between.filter((edge) => isWritten(edge.id))
    const link = named.find((edge) => edge.id === encoded(name.id))
    if (link) return link
    const message = 'No link between these parts is called ' + name.id + '.'
    if (!named.length) fail('E_REFERENCE', token(index), message, repair)
    const choices = named.map((edge) => spelledId(decodeURIComponent(edge.id)))
    rejectChoice('E_REFERENCE', token(index), message, 'Use one of: ' + choices.join(', ') + '.', choices)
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
    if (previous && name === 'changes')
      fail('E_CONFLICT', at, 'This task already has a %%@changes.', 'Put all its parts on one line.', previous)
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
  return {
    syntax, count, value, token, string, quoted, ref, stateEnd, names, namedLink, enumValue, unique, newPhase, action,
  }
}
