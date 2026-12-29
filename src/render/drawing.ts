/** Lays out one still on its paper: the diagram, whatever its type, and the legend under it. */
import type { Diagram } from '../contract.js'
import type { Frame } from '../story/index.js'
import { lookOf, type Prints } from './look.js'
import { text } from './text.js'
import { legend, type BoxKey } from './legend.js'
import { enclosures, onlyName, plate } from './parts.js'
import { fill, platesFor, type Plates } from './plates.js'
import { routes } from './routes.js'
import { windowFor } from './window.js'

/**
 * Draws the inside of one type of diagram, and says where it ends. `x` is the left edge of what the page shows.
 * A type with a legend of its own returns `legend`, so a page loads it only with that type.
 */
export type Draw = (
  view: Diagram,
  frame: Frame,
  layout: 'wide' | 'compact',
  plates: Plates,
  x: number,
  inline?: boolean,
) => {
  markup: string
  height: number
  boxes?: BoxKey
  legend?: (left: number, top: number, width: number) => ReturnType<typeof legend>
}

export const flowchart: Draw = (view, frame, layout, plates, x, inline) => {
  const geometry = view.layouts[layout]
  const p = plates.ordinary
  const links = routes(view, geometry.routes, frame, p, plates.look, undefined, inline ? layout : undefined)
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
  const markup = enclosures(view, layout, p, plates.look) + links.wires + links.labels + parts + links.marks + notes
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

/**
 * Serialize one settled drawing.
 *
 * @param types - How to draw each type. A page passes only the ones it can play.
 * @param prints - The prints of the themes it can draw.
 * @param prefix - The ID of the figure an inline copy belongs to, which describes it.
 * @param header - The title and description of a drawing without a figure.
 */
export function drawing(
  types: Record<string, Draw>,
  prints: Prints,
  view: Diagram,
  frame: Frame,
  layout: 'wide' | 'compact',
  mode: 'light' | 'dark',
  prefix?: string,
  header = '',
) {
  const geometry = view.layouts[layout]
  const content = windowFor(view, geometry)
  const { x, width } = prefix ? content : { x: 0, width: geometry.width }
  const plates = platesFor(lookOf(view, mode, prints, geometry))
  const p = plates.ordinary
  const accessible = prefix
    ? `id="${prefix}:${layout}" aria-hidden="true"`
    : `role="img" aria-labelledby="relay-title relay-desc"`
  const { markup, height: bottom, boxes, legend: ownLegend } = types[view.type ?? 'flowchart'](
    view, frame, layout, plates, x, !!prefix,
  )
  // The figure's text version has the links for the keyboard, and hides this copy from a screen reader.
  const inside = prefix ? markup.replaceAll('<a href=', '<a tabindex="-1" href=') : markup
  const names = geometry.sequence?.names
  const pinned = prefix && names === 'scroll'
  const keyWidth = names ? 328 : content.width
  const key = ownLegend?.(content.x, bottom, keyWidth) ??
    legend(view, plates, content.x, pinned ? 0 : bottom, keyWidth, names, boxes)
  const height = bottom + (pinned ? 0 : key.height)
  // The squares of a figure are behind its map, so the drawing lets them through.
  const onSheet = prefix && plates.look.grid
  const direction = view.type ? 'direction="ltr" ' : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ${accessible} ${direction}data-layout="${layout}" width="${width}" height="${height}" viewBox="${x} 0 ${width} ${height}" font-family="${plates.look.font}" xml:space="preserve" ${prefix ? '' : 'style="font-kerning:none;font-variant-ligatures:none;white-space:pre"'} font-kerning="none" font-variant-ligatures="none" letter-spacing="0" word-spacing="0">` +
    header +
    `<rect x="${x}" width="${width}" height="${height}" ${onSheet ? 'fill="none"' : fill(p.paper)}/>` +
    (onSheet ? '' : plates.look.grid?.({ x, w: width, h: height }, plates.look.ground) ?? '') +
    inside +
    (pinned ? '' : key.markup) +
    '</svg>' +
    (pinned && key.height ? pinnedKey(key, layout, keyWidth) : '')
  )
}
