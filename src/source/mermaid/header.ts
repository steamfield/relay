/** Finds out what type of diagram a source is, from the first line Mermaid reads. */
import type { DiagramType } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { codeOf, type Locate } from './parse.js'
import { pictureReader, pictureReaders } from './pictures/index.js'

const otherDiagram = new RegExp(
  '^(?:(?:xychart|sankey|block|packet|radar|treemap|architecture)(?:-beta)?' +
    '|mindmap|timeline|gitGraph|journey|quadrantChart|requirementDiagram|kanban|C4[A-Z]\\w+)(?=[\\s:;]|$)',
)
const flowchartHeader = /^(?:flowchart|graph)(?=[\s;<>^]|$)/

/** The first word of each type but a flowchart, however it is capitalized, and the name to write. */
const headers: [header: RegExp, message: string, name: string][] = [
  [/^statediagram(?:-v2)?\b/i, 'Expected a state diagram header.', 'stateDiagram or stateDiagram-v2'],
  [/^sequencediagram\b/i, 'Expected sequenceDiagram.', 'sequenceDiagram'],
  [/^erdiagram\b/i, 'Expected erDiagram.', 'erDiagram'],
  [/^classdiagram(?:-v2)?\b/i, 'Expected classDiagram.', 'classDiagram'],
  [/^gantt\b/i, 'Expected gantt.', 'gantt'],
  ...pictureReaders.map(({ header, name }): [RegExp, string, string] =>
    [new RegExp(header.source, 'i'), 'Expected ' + name + '.', name]),
]

/** The words a diagram Relay draws can start with. */
export const startWords = [
  'flowchart', 'sequenceDiagram', 'stateDiagram-v2', 'erDiagram', 'classDiagram', 'gantt',
  ...pictureReaders.map(({ name }) => name),
]

/**
 * Looks past front matter, directives and comments. Broken ones can hide the header, so when nothing
 * is left, use the first line that looks like a header.
 */
export function diagramType(source: string): DiagramType | undefined {
  const code =
    codeOf(source).trim() ||
    /^[ \t]*(flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|erDiagram|classDiagram(?:-v2)?|gantt)(?=[\s;]|$)/m.exec(source)?.[1] ||
    source.split('\n').map((line) => line.trim()).find(pictureReader)
  if (!code) return
  if (flowchartHeader.test(code)) return 'flowchart'
  if (/^sequenceDiagram(?=[\s;]|$)/.test(code)) return 'sequence'
  if (/^stateDiagram(?:-v2)?(?=[\s;]|$)/.test(code)) return 'state'
  if (/^erDiagram(?=[\s;]|$)/.test(code)) return 'er'
  if (/^classDiagram(?:-v2)?(?=[\s;]|$)/.test(code)) return 'class'
  if (/^gantt(?=[\s;]|$)/.test(code)) return 'gantt'
  if (pictureReader(code)) return 'picture'
}

/** Finds where Relay's line goes in a sequence: right after its header, before any message. */
export function afterSequenceHeader(source: string): number {
  return /^\s*sequenceDiagram[^\S\n]*;?/.exec(codeOf(source))![0].length
}

/**
 * Refuses the other diagram types. Mermaid's flowchart parser would call them a mistake.
 *
 * @param code - The source with everything but the diagram blanked.
 * @throws An error with a `diagnostic` at the first line of another type.
 */
export function refuseOtherDiagram(code: string, locate: Locate) {
  const start = code.search(/\S/)
  const [first] = code.slice(start).split('\n', 1)
  for (const [header, message, name] of headers) {
    const written = header.exec(first)
    if (!written) continue
    const capital = /[A-Z]/.exec(name)
    const letters = capital ? ' with a capital ' + capital[0] + '.' : ' in small letters.'
    fail('E_SYNTAX', locate({ start, end: start + written[0].length }), message, 'Write ' + name + letters)
  }
  if (otherDiagram.test(first))
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + first.trimEnd().length }),
      'Relay doesn’t draw ' + /^[\w-]+/.exec(first)![0] + ' yet.',
      'Use a flowchart, a Gantt chart, ' + pictureReaders.map(({ called }) => called + ', ').join('') +
        'or a sequence, state, ER or class diagram, or keep this one for Mermaid.',
    )
}
