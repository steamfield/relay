import type { Colors } from '../color/roles.js'
import type { Theme } from '../theme/index.js'
import { drawingOptions, readTheme } from '../theme/read.js'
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
import { lookOf } from './look.js'
import { squares } from './paper.js'
import { allPrints } from './prints/all.js'
import { nowLine } from './state-now.js'
import { summary } from './summary.js'
import { drawing } from './drawing.js'
import { forDrawing, types } from './svg.js'

export type FigureOptions = { instanceId: string; mode?: 'auto' | 'light' | 'dark'; theme?: Theme; colors?: Colors }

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

/** Says what a page has to load to draw a themed figure, and gives its font and its frames to the stylesheets. */
function themed(view: Diagram) {
  if (!view.look) return { print: '', variables: '' }
  // A frame's colors are variables of the page, so either mode gives the same ones.
  const { print, font, corner, line } = lookOf(view, 'light', allPrints)
  const variables = Object.entries({
    '--relay-font': font,
    '--relay-name-line': line.rest + 'px',
    '--relay-name-radius': corner.part + 'px',
    '--relay-frame-line': (line.area ?? 1) + 'px',
    '--relay-frame-radius': corner.area + 'px',
    ...print.frame(),
    ...(view.look.paper === 'grid' && { '--relay-squares': squares }),
  })
  return { print: ` data-print="${view.look.print}"`, variables: variables.map((entry) => entry.join(':')).join(';') }
}

/** Emit fully readable HTML. Use prepareDocument or renderSheet for color warnings. */
export function renderFigure(input: Diagram, options: FigureOptions): Result<string> {
  const read = drawingOptions(options, ['mode', 'instanceId', 'colors', 'theme'])
  if (!read.ok) return read
  const { instanceId, mode, theme, colors } = read.value
  const checked = theme === undefined && colors === undefined ? success(undefined) : readTheme(theme, colors)
  if (!checked.ok) return checked
  const ready = forDrawing(input, checked.value)
  if (!ready.ok) return ready
  if (checked.value?.look === null && colors === undefined && ready.value.scene) {
    // Switchboard's palette is implicit, even when replacing a published theme.
    const { palette, ...scene } = ready.value.scene
    return figure(scene, instanceId, mode)
  }
  return figure(ready.value.scene, instanceId, mode, checked.value?.palette)
}

/**
 * A section supplies the drawing colors but owns the variables and saved palette itself.
 * @param ties - Where the tasks of a plan lead, and which tasks will change this view. Without it a task only says
 * what it changes, and nothing is planned.
 */
export function figure(
  input: Diagram,
  id: string,
  mode: FigureOptions['mode'] = 'auto',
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
  if (mode !== 'auto' && mode !== 'dark' && mode !== 'light')
    return failure('E_INPUT', 'Unknown figure mode.', 'Use light, dark or auto.')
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
    const drawn = mode === 'dark' ? 'dark' : 'light'
    const drawings = (['wide', 'compact'] as const)
      .map((layout) =>
        layout === 'compact' && view.layouts.compact.plan?.sections
          ? sectioned(view, id, drawn, allPrints, addresses)
          : drawing({ ...types, gantt: plans(addresses) }, allPrints, view, poster.value, layout, drawn, id))
      .join('')
    const threshold = Math.ceil(windowFor(view, view.layouts.wide).width / 64) * 64
    const preview = record
      ? `<div class="relay-preview"><strong>Step ${view.transcript.indexOf(record) + 1} of ${view.transcript.length} · ${escape(record.caption)}</strong>${view.type === 'state' ? nowLine(view, poster.value) : summary(view, poster.value.facts)}</div>`
      : ''
    const data = inert('scene', encoded.value) + inert('plan', encodedPlan.value)
    // Tells a page which code it needs to play this, before it reads the data. A plan never plays, but has code too.
    // A picture has neither, and is named so that a page can tell it from a map.
    const type = view.type && (view.story || view.plan || view.picture) ? ` data-type="${view.type}"` : ''
    const { print, variables } = themed(view)
    const styles = [view.palette && !shared ? paletteStyle(view.palette) : '', variables].filter(Boolean).join(';')
    const style = styles && ` style="${styles}"`
    const region = view.type || view.accessible?.title ? escape(title) : 'System diagram'
    // A drawing with this many links offers a way through them. The page keeps room for the button.
    const follow = !view.type && !view.story && view.edges.length >= 8 ? ' data-follow' : ''
    const label = view.picture?.title || view.title || (!record ? title : '')
    return success(
      `<figure class="relay-figure" id="${id}" data-mode="${mode}" data-metrics="${view.metrics}"${type}${print}${style}>${preview}` +
        `<div class="relay-map" data-fit="${threshold}" tabindex="0" role="region" aria-label="${region}"${follow}${startStyle(view)}>${drawings}</div>` +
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
