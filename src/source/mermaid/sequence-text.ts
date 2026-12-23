/** Finds sequence labels in the original source, before Mermaid expands the entity codes. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import { parseYaml, type YamlPair } from '@mermaid-js/core/preprocess'
import type { SequenceParticipantStmt } from '@mermaid-js/diagram-sequence/language'
import type { Diagnostic, Span } from '../../contract.js'
import { spelledId } from '../../paths.js'
import { issue } from '../diagnostic.mjs'
import { fail } from '../syntax.mjs'
import { readLines } from './labels.js'
import type { Locate, Range } from './parse.js'

const textLimit = 80

/** Mermaid accepts an extra colon before wrap or nowrap. Neither prefix belongs to the label. */
function trimmed(source: string, { start, end }: Range): Range {
  const written = source.slice(start, end)
  const prefix = /^\s*(?::?(?:no)?wrap:\s*)?/.exec(written)![0]
  const first = start + prefix.length
  return { start: first, end: first + written.slice(prefix.length).trimEnd().length }
}

/** Finds a message or note's text after its colon, without the blanks around it. */
export function textRange(source: string, statement: Range): Range {
  const start = source.indexOf(':', statement.start) + 1
  return trimmed(source, { start, end: statement.end })
}

/**
 * Decodes a name or message without changing the offsets used for edits.
 * @throws A positioned diagnostic for text Relay can't draw.
 */
export function sequenceLabel(text: string, range: Range, locate: Locate) {
  return readLines({ text: ampEntities(text), markdown: false, range }, textLimit, locate)
}

/**
 * Reads the original message, including any further colons or comment marks.
 * @throws A positioned diagnostic for text Relay can't draw.
 */
export function messageText(source: string, statement: Range, locate: Locate) {
  const range = textRange(source, statement)
  return sequenceLabel(source.slice(range.start, range.end), range, locate)
}

/** Mermaid reads several lines as a YAML mapping, and a single line with its braces. */
function settings(source: string, { start, end }: Range) {
  const inner = source.slice(start + 2, end - 1)
  const range = inner.trim().includes('\n') ? { start: start + 2, end: end - 1 } : { start: start + 1, end }
  const { root } = parseYaml(source, { ...range, tree: true })
  if (root?.kind === 'map') return root.pairs
  return []
}

function scalarRange(value: NonNullable<YamlPair['value']>) {
  const margin = Number(value.kind === 'scalar' && (value.style === 'single' || value.style === 'double'))
  return { start: value.range.start + margin, end: value.range.end - margin }
}

/** One warning per kind, with a repair at the first occurrence. */
export type Notices = Map<string, { warning: Diagnostic; lines: Set<number> }>

function warn(notices: Notices, key: string, range: Span, message: string, repair: string) {
  const earlier = notices.get(key)
  if (earlier) {
    earlier.lines.add(range.line)
    return
  }
  const warning: Diagnostic = { ...issue('W_IGNORED', message, repair, range), severity: 'warning' }
  notices.set(key, { warning, lines: new Set([range.line]) })
}

/** Lists each kind of participant setting Relay leaves out, in source order. */
export function participantWarnings(notices: Notices) {
  return [...notices.values()].map(({ warning, lines }) => {
    if (lines.size === 1) return warning
    return { ...warning, message: warning.message + ' Lines ' + [...lines].join(', ') + '.' }
  })
}

function checkName(statement: SequenceParticipantStmt, notices: Notices, locate: Locate) {
  const reversed = /^(.+?)\s+as\s+(.+)$/i.exec(statement.name)
  if (reversed)
    warn(
      notices, 'reversed', locate(statement.range),
      'Mermaid reads this as one name.',
      'Write ' + statement.keyword + ' ' + spelledId(reversed[2]) + ' as ' + reversed[1] + '.',
    )
}

function checkSettings(source: string, pairs: YamlPair[], unknown: boolean, notices: Notices, locate: Locate) {
  for (const { key, keyRange, value } of pairs) {
    if (key === 'alias') continue
    if (key !== 'type') {
      warn(
        notices, 'setting:' + key, locate(keyRange),
        'Relay ignores the participant setting ' + key + '.',
        'Keep only type and alias.',
      )
    } else if (unknown && value) {
      const at = scalarRange(value)
      warn(
        notices, 'type', locate(at),
        'Unknown participant type ' + source.slice(at.start, at.end) + '. Relay draws a plain part.',
        'Use participant or actor, or choose a supported type.',
      )
    }
  }
}

/** An explicit alias wins unless it just repeats the ID, as in Mermaid. */
function aliasOf(source: string, { alias, name }: SequenceParticipantStmt, pairs: YamlPair[]) {
  const range = alias && trimmed(source, alias.range)
  const written = range && { range, text: source.slice(range.start, range.end) }
  if (written && written.text !== name) return written
  const given = pairs.findLast(({ key }) => key === 'alias')?.value
  if (given?.kind === 'scalar' && typeof given.value === 'string' && given.value)
    return { range: scalarRange(given), text: given.value }
  return written
}

/**
 * Reads the name in a declaration. A bare declaration leaves any earlier alias in place.
 * @throws A positioned diagnostic for an empty name or text Relay can't draw.
 */
export function participantLabel(
  source: string,
  statement: SequenceParticipantStmt,
  unknown: boolean,
  notices: Notices,
  locate: Locate,
) {
  checkName(statement, notices, locate)
  const pairs = statement.dataRange ? settings(source, statement.dataRange) : []
  checkSettings(source, pairs, unknown, notices, locate)
  const alias = aliasOf(source, statement, pairs)
  if (!alias) return
  const read = sequenceLabel(alias.text, alias.range, locate)
  if (!read.text) fail('E_UNSUPPORTED', read.range, 'A participant needs a name.', 'Write a label.')
  return read
}
