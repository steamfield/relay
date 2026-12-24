/** Gives Mermaid a marker color for each role, and turns what it drew into a marked drawing. */
import type { OwnColor, PictureKind } from '../contract.js'

/** The role a marker stands for, where it fills and where it draws a line. */
export type Markers = ReadonlyMap<string, { fill: string; stroke: string }>

/** Returns Mermaid's theme variables, each with a marker of its own, and what each marker stands for. */
export function variables(
  kind: PictureKind,
  own: readonly OwnColor[],
): { variables: Record<string, unknown>; markers: Markers } {
  throw new Error('not implemented')
}

/**
 * Writes the shapes and words Mermaid drew in the form `parseMarked` reads, with a role for each marker.
 *
 * @throws If the drawing has a color, an element or an attribute that Relay doesn't know.
 */
export function marked(svg: string, markers: Markers): string {
  throw new Error('not implemented')
}
