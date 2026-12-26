import { finish, type Colors } from '../color/roles.js'
import { readOptions } from '../read-options.js'
import { failure, success, type Diagram, type Result, type ViewTies } from '../contract.js'
import { paletteStyle } from '../color/variables.js'
import { validateScene, encodeScene } from '../payload/index.js'
import { encodePlan } from '../payload/plan-wire.js'
import { outcome } from '../story/index.js'
import { describe, relations } from './description.js'
import { type Palette } from '../color/ink.js'
import { escape } from './text.js'
import { startStyle } from './start.js'
import { windowFor } from './window.js'
import { planData } from './gantt-data.js'
import { addressesOf } from './gantt-links.js'
import { plans } from './gantt.js'
import { sectioned } from './gantt-sections.js'
import { plannedLine, plannedRest } from './planned.js'
import { nowLine } from './state-now.js'
import { summary } from './summary.js'
import { drawing } from './drawing.js'
import { forDrawing, types } from './svg.js'

export type FigureOptions = { instanceId: string; theme?: 'auto' | 'light' | 'dark'; colors?: Colors }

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

/** Writes encoded data where a page's script finds it and the browser doesn't run it. Without data it writes nothing. */
const inert = (name: 'scene' | 'plan', body: string) =>
  body ? `<script type="application/json" data-relay-${name}>${body}</script>` : ''

/** Emit fully readable HTML. Use prepareDocument or renderSheet for color warnings. */
export function renderFigure(input: Diagram, options: FigureOptions): Result<string> {
  const read = readOptions(options, ['theme', 'instanceId', 'colors'])
  if (!read.ok) return read
  const { instanceId, theme, colors } = read.value
  const checked = colors === undefined ? success(undefined) : finish(colors)
  if (!checked.ok) return checked
  const ready = forDrawing(input, checked.value)
  return ready.ok ? figure(ready.value.scene, instanceId, theme, checked.value?.palette) : ready
}

/**
 * A section supplies the drawing colors but owns the variables and saved palette itself.
 * @param ties - Where the tasks of a plan lead, and which tasks will change this view. Without it a task only says
 * what it changes, and nothing is planned.
 */
export function figure(
  input: Diagram,
  id: string,
  theme: FigureOptions['theme'] = 'auto',
  palette?: Palette,
  shared = false,
  ties?: ViewTies,
): Result<string> {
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
  const view = palette ? { ...scene.value, palette } : scene.value
  const poster = outcome(view)
  if (!poster.ok) return poster
  const encoded = view.story ? encodeScene(shared ? scene.value : view) : success('')
  if (!encoded.ok) return encoded
  const plan = view.plan && planData(view)
  const encodedPlan = plan ? encodePlan(plan) : success('')
  if (!encodedPlan.ok) return encodedPlan
  try {
    const addresses = addressesOf(ties)
    const { title, record } = describe(view, poster.value)
    const mode = theme === 'dark' ? 'dark' : 'light'
    const drawings = (['wide', 'compact'] as const)
      .map((layout) =>
        layout === 'compact' && view.layouts.compact.plan?.sections
          ? sectioned(view, id, mode, addresses)
          : drawing({ ...types, gantt: plans(addresses) }, view, poster.value, layout, mode, id))
      .join('')
    const threshold = Math.ceil(windowFor(view, view.layouts.wide).width / 64) * 64
    const preview = record
      ? `<div class="relay-preview"><strong>Step ${view.transcript.indexOf(record) + 1} of ${view.transcript.length} · ${escape(record.caption)}</strong>${view.type === 'state' ? nowLine(view, poster.value) : summary(view, poster.value.facts)}</div>`
      : ''
    const data = inert('scene', encoded.value) + inert('plan', encodedPlan.value)
    // Tells a page which code it needs to play this, before it reads the data. A plan never plays, but has code too.
    // A picture has neither, and is named so that a page can tell it from a map.
    const type = view.type && (view.story || view.plan || view.picture) ? ` data-type="${view.type}"` : ''
    const style = view.palette && !shared ? ` style="${paletteStyle(view.palette)}"` : ''
    const region = view.type || view.accessible?.title ? escape(title) : 'System diagram'
    const label = view.picture?.title || view.title || (!record ? title : '')
    return success(
      `<figure class="relay-figure" id="${id}" data-theme="${theme}" data-metrics="${view.metrics}"${type}${style}>${preview}` +
        `<div class="relay-map" data-fit="${threshold}" tabindex="0" role="region" aria-label="${region}"${startStyle(view)}>${drawings}</div>` +
        plannedLine(ties?.planned) +
        '<figcaption>' +
        (label ? `<strong>${escape(label)}</strong>` : '') +
        (view.summary ? `<p>${escape(view.summary)}</p>` : '') +
        `${relations(view, addresses)}${plannedRest(ties?.planned)}${sequence(view)}</figcaption>${data}</figure>`,
    )
  } catch (cause) {
    return failure('E_PAYLOAD', 'The prepared figure is inconsistent.', 'Recompile the graph.', { cause })
  }
}
