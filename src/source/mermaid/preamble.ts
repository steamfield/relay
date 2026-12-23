/** Reads what comes before a diagram's statements: front matter, directives, the type and the direction. */
import type { FlowHeader } from '@mermaid-js/diagram-flowchart/language'
import { parseYaml, preprocess, type PreprocessResult, type YamlPair } from '@mermaid-js/core/preprocess'
import type { Diagnostic, DiagramType, Span, View } from '../../contract.js'
import { issue } from '../diagnostic.mjs'
import { fail } from '../syntax.mjs'
import { codeOf, type Locate, type Range } from './parse.js'

const titleLimit = 80
const directions = new Map<string, View['direction']>([
  ['LR', 'LR'],
  ['RL', 'RL'],
  ['TB', 'TB'],
  ['BT', 'BT'],
])
const otherDiagram = /^(?:classDiagram\b|stateDiagram(?:-v2)?\b)/
const flowchartHeader = /^(?:flowchart|graph)(?=[\s;<>^]|$)/

/**
 * Looks past front matter, directives and comments. Broken ones can hide the header, so when nothing
 * is left, use the first line that looks like a header.
 */
export function diagramType(source: string): DiagramType | undefined {
  const code =
    codeOf(source).trim() || /^[ \t]*(flowchart|graph|sequenceDiagram)(?=[\s;]|$)/m.exec(source)?.[1]
  if (!code) return
  if (flowchartHeader.test(code)) return 'flowchart'
  if (/^sequenceDiagram(?=[\s;]|$)/.test(code)) return 'sequence'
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
  const sequence = /^sequencediagram\b/i.exec(first)
  if (sequence)
    fail(
      'E_SYNTAX',
      locate({ start, end: start + sequence[0].length }),
      'Expected sequenceDiagram.',
      'Write sequenceDiagram with a capital D.',
    )
  if (otherDiagram.test(first))
    fail(
      'E_UNSUPPORTED',
      locate({ start, end: start + first.trimEnd().length }),
      'Expected a flowchart header.',
      'Use flowchart LR or another supported direction.',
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
  return titleText(title, range)
}

/**
 * Reads a single line for the diagram title.
 * @throws A positioned diagnostic for several lines or more than 80 code points.
 */
export function titleText(title: string, range: Span) {
  const text = title.replaceAll('\t', ' ').trim()
  if (/\p{Cc}/u.test(text))
    fail('E_UNSUPPORTED', range, 'Relay can’t show a title with several lines.', 'Write it as one line of text.')
  if ([...text].length > titleLimit)
    fail('E_LIMIT', range, 'Text exceeds ' + titleLimit + ' code points.', 'Shorten the text.')
  return text
}

/**
 * Reads the front matter and the directives.
 *
 * @returns The diagram's title, or an empty string, and at most one warning for each of the two.
 * @throws An error with a `diagnostic` at a title Relay can't show, or a directive that is never closed.
 */
export function readPreamble(source: string, locate: Locate): { title: string; warnings: Diagnostic[] } {
  const preamble = preprocess(source)
  const { directives, diagnostics, frontMatter } = preamble
  const unclosed = diagnostics.find(({ code }) => code === 'UNCLOSED_DIRECTIVE')
  if (unclosed)
    fail('E_UNSUPPORTED', locate(unclosed.range), 'This directive hides the text after it.', 'Close it with }%%.')

  const keys = frontMatterKeys(source, preamble)
  const title = readTitle(keys.findLast(({ key }) => key === 'title'), frontMatter?.title, locate)
  const ignored = (message: string, repair: string, range?: Range) =>
    range ? [{ ...issue('W_IGNORED', message, repair, locate(range)), severity: 'warning' as const }] : []
  // Mermaid warns about front matter it can't read. Its warnings about directives are covered by our own.
  const unread = diagnostics.find(({ code }) => !code.includes('DIRECTIVE'))
  const extra = keys.find(({ key }) => key !== 'title')?.keyRange ?? unread?.range
  return {
    title,
    warnings: [
      ...ignored('Relay uses only the title from front matter.', 'Remove the rest, or keep it for Mermaid.', extra),
      ...ignored(
        'Relay ignores Mermaid’s directives.',
        'Remove it, or keep it for Mermaid.',
        directives[0]?.range,
      ),
    ],
  }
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
