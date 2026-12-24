/** Reads what comes before a diagram's statements: front matter, directives and the direction. */
import type { FlowHeader } from '@mermaid-js/diagram-flowchart/language'
import { parseYaml, preprocess, type PreprocessResult, type YamlPair } from '@mermaid-js/core/preprocess'
import type { View } from '../../contract.js'
import type { Notice } from '../notices.js'
import { fail } from '../syntax.mjs'
import { ignore, ignoredWarnings, type Ignored } from './clicks.js'
import type { Locate } from './parse.js'

const titleLimit = 80
const directions = new Map<string, View['direction']>([
  ['LR', 'LR'],
  ['RL', 'RL'],
  ['TB', 'TB'],
  ['BT', 'BT'],
])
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
