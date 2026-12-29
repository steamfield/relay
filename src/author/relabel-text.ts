/** Spells a replacement name where each Mermaid language accepts it. */
import type { Span } from '../contract.js'
import type { ParsedView } from '../source/index.js'
import type { Edit } from './edits.js'

type Item = ParsedView['nodes'][number] | ParsedView['groups'][number]
interface Name {
  range: Span
  label?: Span
  id: string
  before: string
  rest: string
  text: string
  eol: string
}

function after(range: Span, extra = 0): Span {
  const start = range.end + extra
  const column = range.column + start - range.start
  return { start, end: start, line: range.line, column, endColumn: column }
}

function separate({ range, before, rest, eol }: Name, declaration: string): Edit {
  // Declaring the receiver before the sender would swap their columns.
  if (before.trim()) return { range: after(range, rest.length), text: eol + declaration }
  const start = range.start - before.length
  return { range: { start, end: start, line: range.line, column: 1 }, text: declaration + eol }
}

function flowchart({ range, label, rest, text }: Name): Edit {
  if (label) return { range: label, text }
  const settings = /^[ \t]*@\{[ \t]*/.exec(rest)
  if (settings) return { range: after(range, settings[0].length), text: 'label: "' + text + '", ' }
  return { range: after(range), text: '["' + text + '"]' }
}

function sequence(name: Name): Edit {
  const { range, label, before, rest, text, id } = name
  if (label) return { range: label, text }
  if (!/\b(participant|actor)\s+$/.test(before)) return separate(name, 'participant ' + id + ' as ' + text)
  const settings = /^[ \t]*@\{.*?\}/.exec(rest)
  return { range: after(range, settings?.[0].length), text: ' as ' + text }
}

function state(name: Name): Edit {
  const { range, label, before, id, text } = name
  if (label) return { range: label, text }
  if (/\bstate\s+$/.test(before)) return { range, text: '"' + text + '" as ' + id }
  return separate(name, 'state "' + text + '" as ' + id)
}

function table(name: Name): Edit {
  const { range, label, before, rest, id, text } = name
  if (label) return { range: label, text }
  const alias = '["' + text + '"]'
  if (!before.trim() && /^\s*(?:$|\{|%%)/.test(rest)) return { range: after(range), text: alias }
  return separate(name, id + alias)
}

const generic = /^~([^~\r\n]+)~/

function className(name: Name): Edit {
  const { range, label, before, rest, id, text } = name
  if (label) return { range: label, text }
  const alias = '["' + text + '"]'
  if (!/\b(class|namespace)\s+$/.test(before)) return separate(name, 'class ' + id + alias)
  return { range: after(range, generic.exec(rest)?.[0].length), text: alias }
}

/** A generic type is part of the displayed name, but stays outside its editable label. */
export function displayedName(markdown: string, view: ParsedView, item: Item, label: string) {
  if (view.type !== 'class') return label
  const type = generic.exec(markdown.slice(item.range.end))?.[1]
  return type ? label + '<' + type + '>' : label
}

/** Replaces an existing label or gives a bare ID its first label. */
export function labelEdit(markdown: string, view: ParsedView, item: Item, words: string): Edit {
  const { range, labelRange } = item
  const label = labelRange?.start === range.start ? undefined : labelRange
  const single = label && markdown[label.start - 1] === "'"
  const plain = words.replace(single ? /["'#&<>\\`;%]/g : /["#&<>\\`;%]/g, (character) => '#' + character.charCodeAt(0) + ';')
    .replaceAll('\n', '<br/>')
  // Ordinary words in plain brackets read the same without quotes, so they stay as an author writes them.
  const bracketed = label && markdown[label.start - 1] === '[' && markdown[label.end] === ']'
  const ordinary = !view.type && bracketed && /^[\p{L}\p{N}]+( [\p{L}\p{N}]+)*$/u.test(plain)
  const quote = label && !ordinary && (!view.type || view.type === 'er') && !/["'`]/.test(markdown[label.start - 1])
  const name = {
    range, label,
    id: markdown.slice(range.start, range.end),
    before: markdown.slice(markdown.lastIndexOf('\n', range.start - 1) + 1, range.start),
    rest: markdown.slice(range.end).match(/^[^\r\n]*/)![0],
    text: quote ? '"' + plain + '"' : plain,
    eol: markdown.includes('\r\n') ? '\r\n' : '\n',
  }
  switch (view.type) {
    case 'sequence': return sequence(name)
    case 'state': return state(name)
    case 'er': return table(name)
    case 'class': return className(name)
    default: return flowchart(name)
  }
}
