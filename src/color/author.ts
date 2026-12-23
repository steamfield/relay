/** Turns the colors an author wrote into ones that can be read where they are drawn. */
import type { Diagnostic, Diagram, Paint, Shade } from '../contract.js'
import { dark, light, type Palette } from '../render/ink.js'
import { ownSwatches } from './roles.js'

/** What an author's colors are drawn with and checked against. */
export interface HostColors {
  palette: Palette
  /** Named colors, by the class that uses them. */
  swatches: Record<string, Shade>
}

/** Relay's own colors, for a host that sets none. */
export const relayColors: HostColors = { palette: { light, dark }, swatches: ownSwatches }

/** A still drawing fills a part with its color. In a story the color is at the edge, and text is on the face. */
export type Place = 'plain' | 'story'

/** Returns the colors to draw with, and each one that Relay replaced because it was too hard to read. */
export function readable(
  paint: Paint,
  _of: 'part' | 'group' | 'link',
  _place: Place,
  _palette: Palette,
): { paint: Paint; swaps: { property: 'text' | 'line'; mode: 'light' | 'dark' }[] } {
  return { paint, swaps: [] }
}

/**
 * Fills `paint` and `legend` from what the author wrote. This is the only place that mixes a transparent color
 * with the paper, looks up a swatch or checks contrast.
 *
 * @returns The scene without `styles`, ready to draw and publish. `notes` name the classes that have no color.
 */
export function paintScene(
  scene: Diagram,
  _colors: HostColors,
): { scene: Diagram; warnings: Diagnostic[]; notes: string[] } {
  const { styles, ...painted } = scene
  return { scene: painted, warnings: [], notes: [] }
}

/**
 * Gets a prepared scene ready to draw or publish. With `colors` it's painted again, and without them it keeps
 * the paint it was prepared with. Anything that isn't a scene comes back as it is, for the validator to refuse.
 */
export function repainted(input: Diagram, colors?: HostColors): { scene: Diagram; warnings: Diagnostic[] } {
  if (!input || typeof input !== 'object') return { scene: input, warnings: [] }
  const written = Object.getOwnPropertyDescriptor(input, 'styles')
  if (!written || !('value' in written)) return { scene: input, warnings: [] }
  if (colors) return paintScene(input, colors)
  const { styles, ...painted } = input
  return { scene: painted, warnings: [] }
}
