import { repainted, type HostColors } from '../color/author.js'
import type { Colors } from '../color/roles.js'
import type { Theme } from '../theme/index.js'
import { drawingOptions, readTheme } from '../theme/read.js'
import { failure, success, type Diagram, type Result } from '../contract.js'
import { outcome, type Frame } from '../story/index.js'
import { validateScene } from '../payload/index.js'
import { describe } from './description.js'
import { drawing, flowchart, type Draw } from './drawing.js'
import { type Palette } from '../color/ink.js'
import { escape } from './text.js'
import { plans } from './gantt.js'
import { pictures } from './picture.js'
import { allPrints } from './prints/all.js'
import { conversation } from './sequence.js'
import { stillNames } from './sequence-still.js'
import { states } from './state.js'
import { tables } from './tables.js'
import { behindJobs } from './behind.js'

export type SvgOptions = { layout?: 'wide' | 'compact'; mode?: 'light' | 'dark'; step?: string; theme?: Theme; colors?: Colors }

/** How to draw every type. */
export const types: Record<string, Draw> = {
  flowchart,
  sequence: conversation,
  state: states,
  er: tables,
  class: tables,
  gantt: plans(),
  picture: pictures,
}

/** Titles and describes a drawing that stands alone. A page leaves this to the figure, so the player doesn't carry it. */
function descriptionOf(view: Diagram, frame: Frame) {
  const { title, description } = describe(view, frame)
  return `<title id="relay-title">${escape(title)}</title><desc id="relay-desc">${escape(description)}</desc>`
}

/** Keeps unreadable in-memory styles on the same error path as malformed published paint. */
export function forDrawing(input: Diagram, colors?: HostColors) {
  try {
    // The colors of a picture are inside it, so it's checked before anything reads or copies it.
    const picture = input && typeof input === 'object' && Object.getOwnPropertyDescriptor(input, 'picture')
    const isPicture = picture && (!!picture.get || picture.value !== undefined)
    const checked = isPicture ? validateScene(input) : success(input)
    if (!checked.ok) return checked
    return success(repainted(checked.value, colors, behindJobs))
  } catch (cause) {
    return failure('E_PAYLOAD', 'Could not read the diagram’s colors.', 'Recompile the graph.', { cause })
  }
}

/**
 * Render an offline SVG with fixed colors, a title and a text equivalent.
 * Use prepareDocument or renderSheet for color warnings.
 */
export function renderSvg(input: Diagram, options: SvgOptions = {}): Result<string> {
  const read = drawingOptions(options, ['mode', 'step', 'layout', 'colors', 'theme'])
  if (!read.ok) return read
  const { theme, colors, ...settings } = read.value
  const checked = theme === undefined && colors === undefined ? success(undefined) : readTheme(theme, colors)
  if (!checked.ok) return checked
  const ready = forDrawing(input, checked.value)
  return ready.ok ? still(ready.value.scene, settings, checked.value?.palette) : ready
}

/** Draw one still with the palette prepared for this export or the whole sheet. */
export function still(
  input: Diagram,
  { layout = 'wide', mode = 'light', step }: Omit<SvgOptions, 'colors' | 'theme'>,
  palette?: Palette,
): Result<string> {
  if ((layout !== 'wide' && layout !== 'compact') || (mode !== 'light' && mode !== 'dark'))
    return failure('E_INPUT', 'Unknown SVG layout or mode.', 'Use wide or compact and light or dark.')
  const scene = validateScene(input)
  if (!scene.ok) return scene
  const view = palette ? { ...scene.value, palette } : scene.value
  const frame = outcome(view, step)
  if (!frame.ok) return frame
  try {
    return success(drawing(types, allPrints, stillNames(view, frame.value), frame.value, layout, mode, undefined, descriptionOf(view, frame.value)))
  } catch (cause) {
    return failure('E_PAYLOAD', 'The prepared drawing is inconsistent.', 'Recompile the graph.', { cause })
  }
}
