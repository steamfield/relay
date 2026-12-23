import { readOptions } from './options.js'
import { failure, success, type Diagram, type Result } from '../contract.js'
import { paletteStyle } from '../color/variables.js'
import { validateScene, encodeScene } from '../payload/index.js'
import { outcome } from '../story/index.js'
import { describe } from './description.js'
import { escape } from './ink.js'
import { windowFor } from './window.js'
import { summary } from './summary.js'
import { drawing } from './svg.js'

export type FigureOptions = { instanceId: string; theme?: 'auto' | 'light' | 'dark' }

function sequence(view: Diagram) {
  if (!view.story) return ''
  const steps = view.transcript.map((entry) => {
    const events = entry.events.map((event) => `<li>${escape(event)}</li>`).join('')
    return (
      `<li><strong>${escape(entry.caption)}</strong>` +
      (events ? `<ul>${events}</ul>` : '') +
      (entry.outcome ? `<p>${escape(entry.outcome)}</p>` : '') +
      '</li>'
    )
  })
  return '<ol class="relay-transcript">' + steps.join('') + '</ol>'
}

/** Emit fully readable HTML. Include inert scene data only for a story. */
export function renderFigure(input: Diagram, options: FigureOptions): Result<string> {
  const read = readOptions(options, ['theme', 'instanceId'])
  if (!read.ok) return read
  const { instanceId: id, theme = 'auto' } = read.value
  if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(id))
    return failure(
      'E_INPUT',
      'A page-unique figure ID is required.',
      'Use up to 128 letters, digits, hyphens or underscores starting with a letter.',
    )
  if (theme !== 'auto' && theme !== 'dark' && theme !== 'light')
    return failure('E_INPUT', 'Unknown figure theme.', 'Use light, dark or auto.')
  const scene = validateScene(input)
  if (!scene.ok) return scene
  const view = scene.value,
    poster = outcome(view)
  if (!poster.ok) return poster
  const encoded = view.story ? encodeScene(view) : success('')
  if (!encoded.ok) return encoded
  try {
    const { title, inventory, record } = describe(view, poster.value)
    const drawings = (['wide', 'compact'] as const)
      .map((layout) => drawing(view, poster.value, layout, theme === 'dark' ? 'dark' : 'light', id))
      .join('')
    const threshold = Math.ceil(windowFor(view, view.layouts.wide).width / 64) * 64
    const preview = record
      ? `<div class="relay-preview"><strong>Step ${view.transcript.indexOf(record) + 1} of ${view.transcript.length} · ${escape(record.caption)}</strong>${summary(view, poster.value.facts)}</div>`
      : ''
    const data = encoded.value
      ? `<script type="application/json" data-relay-scene>${encoded.value}</script>`
      : ''
    const style = view.palette ? ` style="${paletteStyle(view.palette)}"` : ''
    const label = view.title || (!record ? title : '')
    return success(
      `<figure class="relay-figure" id="${id}" data-theme="${theme}" data-metrics="${view.metrics}"${style}>${preview}` +
        `<div class="relay-map" data-fit="${threshold}" tabindex="0" role="region" aria-label="System diagram">${drawings}</div>` +
        '<figcaption>' +
        (label ? `<strong>${escape(label)}</strong>` : '') +
        (view.summary ? `<p>${escape(view.summary)}</p>` : '') +
        `<p class="relay-relations">${escape(inventory)}</p>${sequence(view)}</figcaption>${data}</figure>`,
    )
  } catch (cause) {
    return failure('E_PAYLOAD', 'The prepared figure is inconsistent.', 'Recompile the graph.', { cause })
  }
}
