/** Turns the fields and methods of one class into rows, preserving the order within each section. */
import type { ClassMember, ClassMemberNode, ClassNode } from '@mermaid-js/diagram-class/language'
import { parseGenericTypes, REFERENCES } from '@mermaid-js/shared/parser/generic-types'
import { oneLine, type Row, type Section } from '../../contract.js'
import { mostRows } from '../../payload/limits.js'
import { fail } from '../syntax.mjs'
import type { Locate } from './parse.js'
import { checkCount, readText } from './reading.js'

const visibility = { '+': 'public', '-': 'private', '#': 'protected', '~': 'package' } as const

/** A trailing word is a field name. An array suffix or a value such as 0 stays with the whole line. */
function field(text: string) {
  // A colon in a quoted value, in a generic or in a name such as std::string doesn't start a type.
  const colon = text.replace(/"[^"]*"|'[^']*'|::|~[^~]*~/g, (found) => ' '.repeat(found.length)).indexOf(':')
  if (colon > 0 && text.slice(colon + 1).trim())
    return { name: text.slice(0, colon), type: text.slice(colon + 1) }
  const word = /[ \t]+([\p{L}_$][\p{L}\p{N}_$]*)$/u.exec(text)
  return word ? { name: word[1], type: text.slice(0, word.index) } : { name: text }
}

/**
 * Writes `Map~String, List~Order~~` with angle brackets, as entities. Mermaid's own function loses its place when a
 * comma stands before a generic inside another one, so it only gets text whose tildes don't pair up.
 */
function angled(text: string) {
  let depth = 0
  let lowest = 0
  const paired = text.replace(/~/g, (_, at: number) => {
    const opens = /[\p{L}\p{N}_]/u.test(text[at - 1] ?? '') && /[\p{L}_?]/u.test(text[at + 1] ?? '')
    depth += opens ? 1 : -1
    lowest = Math.min(lowest, depth)
    return opens ? '&lt;' : '&gt;'
  })
  return depth === 0 && lowest === 0 ? paired : parseGenericTypes(text, REFERENCES)
}

/** Mermaid takes a field whose type is a function, as in `onChange: (order) => void`, for a method. */
const isMethod = ({ kind, name }: ClassMember) => kind === 'method' && !name.trimEnd().endsWith(':')

function row(member: ClassMember, node: ClassMemberNode, locate: Locate): Row {
  const { name, parameters, returnType, classifier, kind } = member
  const read = (text: string) => {
    if (/[\p{L}\p{N}_](?:<(?![bB][rR]\b)[\p{L}?]|[ \t]+<[\p{Lu}?])/u.test(text))
      fail('E_UNSUPPORTED', locate(node.range), 'Relay can’t read angle brackets in a member.',
        'Write List~String~ for List<String>.')
    return oneLine(readText(angled(text), node.range, locate).text)
  }
  if (!name.trim()) return { name: read(node.text) }
  const call = kind === 'method' ? name + '(' + parameters + ')' : name
  const parts = isMethod(member)
    ? { name: call, type: returnType.replace(/^(?:->|:)/, '') }
    : field((kind === 'method' ? call + ' ' + returnType : name).trim())
  const title = read(parts.name)
  if (!title)
    fail('E_UNSUPPORTED', locate(node.range), 'A member needs a name.', 'Write a field or method name.')
  const type = parts.type && read(parts.type)
  return {
    name: title,
    ...(type && { type }),
    ...(member.visibility && { visibility: visibility[member.visibility] }),
    ...(classifier === '$' && { static: true }),
    ...(classifier === '*' && { abstract: true }),
  }
}

/**
 * Reads members in source order so a limit points at the first excess row, even across several blocks.
 * @throws A positioned diagnostic for excess rows or text a row can't hold.
 */
export function classSections(
  { attributes, methods }: ClassNode, members: Map<string, ClassMemberNode>, locate: Locate,
) {
  const fields: Row[] = []
  const calls: Row[] = []
  const lines = [...attributes, ...methods].sort((a, b) =>
    members.get(a.ast)!.range.start - members.get(b.ast)!.range.start,
  )
  for (const [i, member] of lines.entries()) {
    const node = members.get(member.ast)!
    checkCount(i + 1, mostRows, 'members in one class', locate(node.range))
    const rows = isMethod(member) ? calls : fields
    rows.push(row(member, node, locate))
  }
  const sections: Section[] = []
  if (fields.length) sections.push({ kind: 'fields', rows: fields })
  if (calls.length) sections.push({ kind: 'methods', rows: calls })
  return sections
}
