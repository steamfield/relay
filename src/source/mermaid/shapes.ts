/** Reads `@{ shape, label }` after a part's ID, and turns Mermaid's names for shapes into Relay's outlines. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import { parseYaml, type YamlPair } from '@mermaid-js/core/preprocess'
import type { Part } from '../../contract.js'
import { fail } from '../syntax.mjs'
import type { WrittenText } from './labels.js'
import type { Locate, Range } from './parse.js'

/** What a part says about itself in `@{…}`. */
export interface ShapeData {
  shape?: Part['shape']
  label?: WrittenText
}

const names: Partial<Record<Part['shape'], string[]>> = {
  square: ['rect', 'proc', 'process', 'rectangle'],
  round: ['rounded', 'event'],
  diamond: ['diam', 'decision', 'diamond', 'question'],
  cylinder: ['cyl', 'db', 'database', 'cylinder'],
  stacked: [
    'st-rect',
    'procs',
    'processes',
    'stacked-rectangle',
    'docs',
    'documents',
    'st-doc',
    'stacked-document',
  ],
  // Mermaid draws `note` as a rectangle. The word says what its author wants.
  note: ['note', 'comment', 'brace', 'brace-l'],
}
const outlines = new Map(
  Object.entries(names).flatMap(([shape, all]) => all.map((name) => [name, shape as Part['shape']] as const)),
)
/** Mermaid starts a new line where a quoted text continues on the next line of the source. */
const quotedBreak = (quoted: string) => quoted.replace(/\n\s*/g, '<br/>')

/** Lists the settings with their places. Mermaid reads a block over several lines as YAML without braces. */
function settings(source: string, { start, end }: Range, locate: Locate): YamlPair[] {
  const inner = { start: start + '@{'.length, end: end - '}'.length }
  const several = source.slice(inner.start, inner.end).replace(/"[^"]*"/g, quotedBreak).includes('\n')
  const { root } = parseYaml(source, { ...(several ? inner : { start: start + '@'.length, end }), tree: true })
  if (root?.kind === 'map') return root.pairs
  fail(
    'E_UNSUPPORTED',
    locate({ start, end }),
    'Relay can’t read these settings.',
    'Write them as @{ shape: docs, label: "Text" }.',
  )
}

function readShape({ keyRange, value }: YamlPair, source: string, locate: Locate) {
  const name = value?.kind === 'scalar' ? String(value.value) : ''
  const shape = outlines.get(name)
  if (shape) return shape
  const written = value && source.slice(value.range.start, value.range.end).trim()
  fail(
    'E_UNSUPPORTED',
    locate(value && written ? value.range : keyRange),
    'Relay can’t draw this shape yet.',
    'Use rect, rounded, diam, cyl, docs or note.',
  )
}

function readText({ keyRange, value }: YamlPair, source: string, locate: Locate): WrittenText {
  const written = value && source.slice(value.range.start, value.range.end)
  if (value?.kind !== 'scalar' || !written)
    fail('E_UNSUPPORTED', locate(value && written ? value.range : keyRange), 'This label has no text.', 'Write a label.')
  const quoted = value.style === 'double' || value.style === 'single'
  const text = value.style === 'double' ? parseYaml(quotedBreak(written)).value : value.value
  const markdown = /^`([^`]*)`$/.exec(String(text).trim())
  const margin = Number(quoted)
  return {
    // Mermaid turns #lt; into &lt; in brackets. Here the text comes as it was written.
    text: ampEntities(markdown ? markdown[1] : String(text)),
    markdown: !!markdown,
    range: { start: value.range.start + margin, end: value.range.end - margin },
  }
}

/**
 * Reads the settings of a part.
 *
 * @param range - From the `@` to the closing brace.
 * @throws An error with a `diagnostic` at a shape Relay can't draw, or at any setting but `shape` and `label`.
 */
export function readShapeData(source: string, range: Range, locate: Locate): ShapeData {
  const read: ShapeData = {}
  for (const setting of settings(source, range, locate)) {
    if (setting.key === 'shape') read.shape = readShape(setting, source, locate)
    else if (setting.key === 'label') read.label = readText(setting, source, locate)
    else
      fail(
        'E_UNSUPPORTED',
        locate(setting.keyRange),
        'Relay reads only shape and label here.',
        'Remove ' + setting.key + '.',
      )
  }
  return read
}
