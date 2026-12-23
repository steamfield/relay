/** Reads `@{ shape, label }` after a part's ID, and turns Mermaid's names for shapes into Relay's outlines. */
import { ampEntities } from '@mermaid-js/core/parser-kit/support'
import { parseYaml, type YamlPair } from '@mermaid-js/core/preprocess'
import type { Diagnostic, Part, Span } from '../../contract.js'
import { issue } from '../diagnostic.mjs'
import { fail } from '../syntax.mjs'
import type { WrittenText } from './labels.js'
import type { Locate, Range } from './parse.js'

/** What a part says about itself in `@{…}`. */
export interface ShapeData {
  shape?: Part['shape']
  label?: WrittenText
}

const names: Record<Part['shape'], string[]> = {
  square: [
    'rect', 'proc', 'process', 'rectangle', 'console', 'browser', 'person', 'text', 'bpmn-activity',
    'tag-rect', 'tagged-rectangle', 'tag-proc', 'tagged-process', 'notch-rect', 'card', 'notched-rectangle',
  ],
  round: ['rounded', 'event', 'state', 'delay', 'half-rounded-rectangle', 'cloud'],
  pill: ['stadium', 'terminal', 'pill'],
  circle: [
    'circle', 'circ', 'sm-circ', 'start', 'small-circle', 'f-circ', 'junction', 'filled-circle',
    'cross-circ', 'summary', 'crossed-circle', 'fork', 'join', 'anchor', 'bang', 'bpmn-start',
  ],
  ring: [
    'dbl-circ', 'double-circle', 'doublecircle', 'fr-circ', 'stop', 'framed-circle',
    'bpmn-intermediate', 'bpmn-boundary', 'bpmn-end',
  ],
  diamond: ['diam', 'decision', 'diamond', 'question', 'choice', 'bpmn-gateway'],
  hexagon: ['hex', 'hexagon', 'prepare', 'notch-pent', 'loop-limit', 'notched-pentagon'],
  cylinder: [
    'cyl', 'db', 'database', 'cylinder', 'lin-cyl', 'disk', 'lined-cylinder',
    'bow-rect', 'stored-data', 'bow-tie-rectangle', 'datastore', 'data-store', 'bucket', 'bpmn-data-store',
    'win-pane', 'internal-storage', 'window-pane',
  ],
  pipe: ['h-cyl', 'das', 'horizontal-cylinder'],
  slanted: [
    'lean-r', 'lean-right', 'in-out', 'lean-l', 'lean-left', 'out-in',
    'trap-b', 'priority', 'trapezoid-bottom', 'trapezoid', 'trap-t', 'manual', 'trapezoid-top', 'inv-trapezoid',
    'sl-rect', 'manual-input', 'sloped-rectangle', 'curv-trap', 'curved-trapezoid', 'display',
    'flip-tri', 'manual-file', 'flipped-triangle', 'bolt', 'com-link', 'lightning-bolt',
    'tri', 'extract', 'triangle', 'hourglass', 'collate', 'odd',
  ],
  document: [
    'doc', 'document', 'tag-doc', 'tagged-document', 'lin-doc', 'lined-document', 'flag', 'paper-tape', 'bpmn-data',
  ],
  stacked: [
    'st-rect', 'procs', 'processes', 'stacked-rectangle', 'docs', 'documents', 'st-doc', 'stacked-document',
    'folder', 'directory',
  ],
  framed: [
    'fr-rect', 'subprocess', 'subproc', 'framed-rectangle', 'subroutine', 'composite',
    'lin-rect', 'lined-rectangle', 'lined-process', 'lin-proc', 'shaded-process',
    'div-rect', 'div-proc', 'divided-rectangle', 'divided-process',
  ],
  note: ['note', 'comment', 'brace', 'brace-l', 'brace-r', 'braces', 'bpmn-annotation'],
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

/**
 * Narrows Mermaid's error on a whole settings block to the name it refused.
 * @throws A positioned diagnostic if the block can't be read.
 */
export function shapeRange(source: string, range: Range, locate: Locate) {
  // A diagnostic stops at the first newline, even in a block that continues.
  const block = /^@\{(?:[^"}]|"[^"]*")*\}/.exec(source.slice(range.start))
  if (!block) return
  const end = range.start + block[0].length
  const pair = settings(source, { start: range.start, end }, locate).findLast(({ key }) => key === 'shape')
  const value = pair?.value
  if (value?.kind !== 'scalar') return
  const margin = Number(value.style === 'double' || value.style === 'single')
  return locate({ start: value.range.start + margin, end: value.range.end - margin })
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

type Picture = 'icon' | 'img'
/** Places where an author asked for a picture. */
export type Pictures = Map<Picture, Span[]>

/** Lists the affected lines once per kind of picture. */
export function pictureWarnings(pictures: Pictures): Diagnostic[] {
  return [...pictures].map(([kind, places]) => {
    const lines = [...new Set(places.map(({ line }) => line))]
    const what = kind === 'icon' ? 'icons' : 'images'
    const where = (lines.length === 1 ? 'line ' : 'lines ') + lines.join(', ')
    const message = 'Relay leaves out the ' + what + ' on ' + where + '.'
    return { ...issue('W_IGNORED', message, 'Use the label to describe the part.', places[0]), severity: 'warning' }
  })
}

/** Reads the settings of a part. @throws A positioned diagnostic for a setting Relay cannot draw. */
export function readShapeData(source: string, range: Range, locate: Locate, pictures: Pictures): ShapeData {
  const read: ShapeData = {}
  const pairs = settings(source, range, locate)
  let picture = false
  for (const { key, keyRange, value } of pairs) {
    const icon = key === 'shape' && value?.kind === 'scalar' && value.value === 'icon'
    const kind = icon ? 'icon' : key
    if (kind !== 'icon' && kind !== 'img') continue
    const places = pictures.get(kind) ?? []
    places.push(locate(icon ? value.range : keyRange))
    pictures.set(kind, places)
    picture = true
  }
  for (const setting of pairs) {
    if (picture && ['icon', 'img', 'form', 'pos', 'h', 'w', 'constraint', 'shape'].includes(setting.key)) continue
    if (setting.key === 'shape') read.shape = readShape(setting, source, locate)
    else if (setting.key === 'label') read.label = readText(setting, source, locate)
    else
      fail(
        'E_UNSUPPORTED',
        locate(setting.keyRange),
        'Relay can’t draw this setting.',
        'Remove ' + setting.key + '.',
      )
  }
  if (picture) read.shape = 'square'
  return read
}
