/** Reads what comes before a diagram's statements: front matter, directives, the type and the direction. */
import type { FlowHeader } from '@mermaid-js/diagram-flowchart/language'
import { parseYaml, preprocess, type PreprocessResult, type YamlPair } from '@mermaid-js/core/preprocess'
import type { DiagramType, View } from '../../contract.js'
import type { Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import { ignore, ignoredWarnings, type Ignored } from './clicks.js'
import { codeOf, type Locate } from './parse.js'

const titleLimit = 80
const directions = new Map<string, View['direction']>([
  ['LR', 'LR'],
  ['RL', 'RL'],
  ['TB', 'TB'],
  ['BT', 'BT'],
])
const otherDiagram = new RegExp(
  '^(?:(?:xychart|sankey|block|packet|radar|treemap|architecture)(?:-beta)?' +
    '|mindmap|timeline|gitGraph|journey|quadrantChart|requirementDiagram|kanban|C4[A-Z]\\w+)(?=[\\s:;]|$)',
)
const flowchartHeader = /^(?:flowchart|graph)(?=[\s;<>^]|$)/

/**
 * Looks past front matter, directives and comments. Broken ones can hide the header, so when nothing
 * is left, use the first line that looks like a header.
 */
export function diagramType(source: string): DiagramType | undefined {
  const code =
    codeOf(source).trim() || /^[ \t]*(flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|erDiagram|classDiagram(?:-v2)?|gantt|pie)(?=[\s;]|$)/m.exec(source)?.[1]
  if (!code) return
  if (flowchartHeader.test(code)) return 'flowchart'
  if (/^sequenceDiagram(?=[\s;]|$)/.test(code)) return 'sequence'
  if (/^stateDiagram(?:-v2)?(?=[\s;]|$)/.test(code)) return 'state'
  if (/^erDiagram(?=[\s;]|$)/.test(code)) return 'er'
  if (/^classDiagram(?:-v2)?(?=[\s;]|$)/.test(code)) return 'class'
  if (/^gantt(?=[\s;]|$)/.test(code)) return 'gantt'
  if (/^pie(?=[\s:;]|$)/.test(code)) return 'picture'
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
  for (const [header, message, name] of [
    [/^statediagram(?:-v2)?\b/i, 'Expected a state diagram header.', 'stateDiagram or stateDiagram-v2'],
    [/^sequencediagram\b/i, 'Expected sequenceDiagram.', 'sequenceDiagram'],
    [/^erdiagram\b/i, 'Expected erDiagram.', 'erDiagram'],
    [/^classdiagram(?:-v2)?\b/i, 'Expected classDiagram.', 'classDiagram'],
    [/^gantt\b/i, 'Expected gantt.', 'gantt'],
    [/^pie(?=[\s:;]|$)/i, 'Expected pie.', 'pie'],
  ] as const) {
    const written = header.exec(first)
    if (!written) continue
    const range = locate({ start, end: start + written[0].length })
    const letters = name === 'gantt' || name === 'pie' ? ' in small letters.' : ' with a capital D.'
    fail('E_SYNTAX', range, message, 'Write ' + name + letters)
  }
  if (otherDiagram.test(first))
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + first.trimEnd().length }),
      'Relay doesn’t draw ' + /^[\w-]+/.exec(first)![0] + ' yet.',
      'Use a flowchart, a Gantt chart, a pie chart, or a sequence, state, ER or class diagram, or keep this one for Mermaid.',
    )
}

/** Lists the keys of the front matter with their places. Anything but a list of keys gives none. */
function frontMatterKeys(source: string, { frontMatter }: PreprocessResult): YamlPair[] {
  if (!frontMatter) return []
  const { range, yamlRange } = frontMatter
  const [indent] = /^[^\S\r\n]*/.exec(source.slice(range.start))!
  const { root } = parseYaml(source, { ...yamlRange, indent, tree: true })
  return root?.kind === 'map' ? root.pairs : []
}

/** Reads the title the way Mermaid does: as text, marks and all, and none for an empty value. */
function readTitle(pair: YamlPair | undefined, title: string | undefined, locate: Locate) {
  if (!pair?.value || !title?.trim()) return ''
  const range = locate(pair.value.range)
  if (pair.value.kind !== 'scalar')
    fail('E_UNSUPPORTED', range, 'Relay can’t show a list as a title.', 'Write the title as one line of text.')
  const text = title.replaceAll('\t', ' ').trim()
  if (/\p{Cc}/u.test(text))
    fail('E_UNSUPPORTED', range, 'Relay can’t show a title with several lines.', 'Write it as one line of text.')
  if ([...text].length > titleLimit)
    fail('E_LIMIT', range, 'Text exceeds ' + titleLimit + ' code points.', 'Shorten the text.')
  return text
}

/**
 * Finds the front matter and the directives, and reads the title.
 *
 * @returns The title or an empty string, the keys of the front matter, and what Mermaid found.
 * @throws An error with a `diagnostic` at a title Relay can't show, or a directive that is never closed.
 */
export function openPreamble(source: string, locate: Locate) {
  const preamble = preprocess(source)
  const unclosed = preamble.diagnostics.find(({ code }) => code === 'UNCLOSED_DIRECTIVE')
  if (unclosed)
    fail('E_UNSUPPORTED', locate(unclosed.range), 'This directive hides the text after it.', 'Close it with }%%.')
  const keys = frontMatterKeys(source, preamble)
  const title = readTitle(keys.findLast(({ key }) => key === 'title'), preamble.frontMatter?.title, locate)
  return { title, keys, preamble }
}

/**
 * Reads the front matter and the directives.
 *
 * @returns The diagram's title, or an empty string, and at most one warning for each of the two.
 * @throws An error with a `diagnostic` at a title Relay can't show, or a directive that is never closed.
 */
export function readPreamble(source: string, locate: Locate): { title: string; warnings: Notice[] } {
  const { title, keys, preamble: { directives, diagnostics } } = openPreamble(source, locate)
  const ignored: Ignored = new Map()
  const front = 'front matter other than the title'
  for (const pair of keys) if (pair.key !== 'title') ignore(ignored, front, locate(pair.keyRange))
  for (const problem of diagnostics)
    if (!problem.code.includes('DIRECTIVE')) ignore(ignored, front, locate(problem.range))
  for (const directive of directives) ignore(ignored, 'Mermaid’s directives', locate(directive.range))
  return { title, warnings: ignoredWarnings(ignored) }
}

/**
 * Reads the direction. Mermaid runs a flowchart without one from top to bottom.
 *
 * @throws An error with a `diagnostic` for a header that asks for another layout.
 */
export function readDirection(header: FlowHeader, locate: Locate): View['direction'] {
  const direction = directions.get(header.direction)
  if (!direction || !['graph', 'flowchart'].includes(header.keyword))
    fail(
      'E_UNSUPPORTED',
      locate(header.range),
      'Expected a flowchart header.',
      'Use flowchart LR or another supported direction.',
    )
  return direction
}
