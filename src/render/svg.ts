import { finish, type Colors } from '../color/roles.js'
import { readOptions } from './options.js'
import { heading, failure, success, type Diagram, type Result } from '../contract.js'
import { groupsAround } from '../groups.js'
import { outcome, type Frame } from '../story/index.js'
import { validateScene } from '../payload/index.js'
import { describe } from './description.js'
import { escape, text, light, dark, type Palette } from './ink.js'
import { windowFor } from './window.js'
import { legend } from './legend.js'
import { ground, offset, onlyName, plate } from './parts.js'
import { fill, platesFor, stroke, type Plates } from './plates.js'
import { routes } from './routes.js'
import { sequence } from './sequence.js'

export type SvgOptions = { layout?: 'wide' | 'compact'; theme?: 'light' | 'dark'; step?: string; colors?: Colors }

function enclosures(view: Diagram, layout: 'wide' | 'compact', p: Plates['ordinary']) {
  const nested = view.groups.some((group) => group.parent)
  const areas = view.layouts[layout].groups
  const groups = new Map(view.groups.map((g) => [g.id, g]))
  const level = (id: string) => groupsAround(view.groups, id).length
  const slip = nested && layout === 'compact' ? 6 : 9
  // A link can put a group inside one whose header comes later. Paint all grounds before inner outlines.
  const ordered = nested ? areas.toSorted((a, b) => level(a.id) - level(b.id)) : areas
  return ordered.map((g) => {
    const group = groups.get(g.id)!
    const shape = `x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="7"`
    const frame = group.parent
      ? `<rect fill="none" ${stroke(p.border)} ${shape}/>`
      : offset('rect', shape, slip, p[ground(group, view)], undefined, stroke(p.border))
    return (
      `<g data-group="${escape(g.id)}">${frame}` +
      text(heading(group), g.headingX, g.headingY, p.heading, 650, nested ? 14 : 13) +
      '</g>'
    )
  }).join('')
}

function flowchart(view: Diagram, frame: Frame, layout: 'wide' | 'compact', plates: Plates, x: number) {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const links = routes(view, geometry.routes, frame, p)
  let height = geometry.height
  let notes = ''
  for (const note of links.footnotes) {
    for (const line of note.lines) {
      notes += text(line, x + 14, height + 17, note.color, 600)
      height += 19
    }
    height += 8
  }
  const boxOf = (n: { id: string }) => geometry.boxes.find((b) => b.id === n.id)!
  // Icons and statuses need a shared left edge, so names are centered only when every box holds just a name.
  const centered = view.nodes.every((n) => onlyName(n, boxOf(n)))
  const parts = view.nodes
    .map((n) =>
      plate(n, boxOf(n), frame.facts, plates, centered, !view.story),
    )
    .join('')
  const markup = enclosures(view, layout, p) + links.wires + links.labels + parts + links.marks + notes
  return { markup, height }
}

// The map keeps just two direct SVG children for the player and explorer.
function pinnedKey(key: ReturnType<typeof legend>, layout: 'wide' | 'compact', width: number) {
  return (
    `<div aria-hidden="true" data-layout="${layout}" style="position:sticky;left:0;right:0;width:${width}px">` +
    `<svg xmlns="http://www.w3.org/2000/svg" direction="ltr" width="${width}" height="${key.height}">` +
    key.markup + '</svg></div>'
  )
}

/** Titles and describes a drawing that stands alone. A page leaves this to the figure, so the player doesn't carry it. */
function descriptionOf(view: Diagram, frame: Frame) {
  const { title, description } = describe(view, frame)
  return `<title id="relay-title">${escape(title)}</title><desc id="relay-desc">${escape(description)}</desc>`
}

/**
 * Serialize one settled drawing.
 *
 * @param prefix - The ID of the figure an inline copy belongs to, which describes it.
 * @param header - The title and description of a drawing without a figure.
 */
export function drawing(
  view: Diagram,
  frame: Frame,
  layout: 'wide' | 'compact',
  theme: 'light' | 'dark',
  prefix?: string,
  header = '',
) {
  const geometry = view.layouts[layout]
  const content = windowFor(view, geometry)
  const { x, width } = prefix ? content : { x: 0, width: geometry.width }
  const plates = platesFor((view.palette ?? { light, dark })[theme])
  const p = plates.ordinary
  const accessible = prefix
    ? `id="${prefix}:${layout}" aria-hidden="true"`
    : `role="img" aria-labelledby="relay-title relay-desc"`
  const isSequence = view.type === 'sequence'
  const { markup, height: bottom } = isSequence
    ? { markup: sequence(view, geometry, null, plates), height: geometry.height }
    : flowchart(view, frame, layout, plates, x)
  const names = geometry.sequence?.names
  const pinned = prefix && names === 'scroll'
  const keyWidth = names ? 328 : content.width
  const unnamed = geometry.groups.filter(({ listed }) => listed).map(({ id }) => id)
  const key = legend(view, plates, content.x, pinned ? 0 : bottom, keyWidth, names, unnamed)
  const height = bottom + (pinned ? 0 : key.height)
  const direction = isSequence ? 'direction="ltr" ' : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ${accessible} ${direction}data-layout="${layout}" width="${width}" height="${height}" viewBox="${x} 0 ${width} ${height}" font-family="system-ui, sans-serif" xml:space="preserve" ${prefix ? '' : 'style="font-kerning:none;font-variant-ligatures:none;white-space:pre"'} font-kerning="none" font-variant-ligatures="none" letter-spacing="0" word-spacing="0">` +
    header +
    `<rect x="${x}" width="${width}" height="${height}" ${fill(p.paper)}/>` +
    markup +
    (pinned ? '' : key.markup) +
    '</svg>' +
    (pinned && key.height ? pinnedKey(key, layout, keyWidth) : '')
  )
}

/**
 * Render an offline SVG with fixed colors, a title and a text equivalent.
 * Use prepareDocument or renderSheet for color warnings.
 */
export function renderSvg(input: Diagram, options: SvgOptions = {}): Result<string> {
  const read = readOptions(options, ['theme', 'step', 'layout', 'colors'])
  if (!read.ok) return read
  const { colors, ...settings } = read.value
  if (colors === undefined) return still(input, settings)
  const checked = finish(colors)
  return checked.ok ? still(input, settings, checked.value.palette) : checked
}

/** Draw one still with the palette prepared for this export or the whole sheet. */
export function still(
  input: Diagram,
  { layout = 'wide', theme = 'light', step }: Omit<SvgOptions, 'colors'>,
  palette?: Palette,
): Result<string> {
  if ((layout !== 'wide' && layout !== 'compact') || (theme !== 'light' && theme !== 'dark'))
    return failure('E_INPUT', 'Unknown SVG layout or theme.', 'Use wide or compact and light or dark.')
  const scene = validateScene(input)
  if (!scene.ok) return scene
  const view = palette ? { ...scene.value, palette } : scene.value
  const frame = outcome(view, step)
  if (!frame.ok) return frame
  try {
    return success(drawing(view, frame.value, layout, theme, undefined, descriptionOf(view, frame.value)))
  } catch (cause) {
    return failure('E_PAYLOAD', 'The prepared drawing is inconsistent.', 'Recompile the graph.', { cause })
  }
}
