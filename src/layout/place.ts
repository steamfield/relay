/** Lays out one resolved view, and says how the result fits its column when an author wants to know. */
import { failure, freeze, success } from '../contract.js'
import type { Geometry, Result, Span, View } from '../contract.js'
import { LayoutError } from './error.js'
import { fitOf, type Arrangement, type Fit } from './fit.js'
import { layout as arrange } from './flowchart.js'
import { layoutGantt } from './gantt.js'
import { messages } from './messages.js'
import { validateGraph, validateWidth } from './input.js'
import { layoutSequence } from './sequence.js'
import { layoutStructure } from './structure.js'
import type { PictureMode } from '../picture/drawing/contract.js'
import { layoutPicture } from '../picture/draw.js'
import { createPlacer, type Placer } from './placer.js'

export interface Placement {
  geometry: Geometry
  /** Works out how the drawing fits. This can lay the view out several more times. */
  fit(): Promise<Fit>
}

/**
 * Place an already resolved graph once, retaining a useful location on route failure.
 *
 * @param mode - Only a picture reads it. A narrow article is as wide as a phone and gets another drawing.
 * @param run - Shared by the drawings of one view, so the engine places no graph twice.
 */
export async function place(
  view: View,
  width: number,
  mode: PictureMode = 'wide',
  run: Placer = createPlacer(),
): Promise<Result<Placement>> {
  try {
    validateGraph(view)
    validateWidth(width)
    if (view.type === 'sequence') {
      const { geometry, fit } = layoutSequence(view, width)
      return success({ geometry: freeze(geometry), fit: async () => fit })
    }
    if (view.type === 'gantt') {
      // A plan has no direction to lose, so it fits any column.
      const { geometry } = layoutGantt(view, width)
      return success({ geometry: freeze(geometry), fit: async () => ({ kind: 'fits' }) })
    }
    if (view.type === 'picture') {
      const { geometry, fit } = layoutPicture(view, width, mode)
      return success({ geometry: freeze(geometry), fit: async () => fit })
    }
    if (view.type) {
      const drawn = await layoutStructure(view, width, run)
      const fit = () => fitOf(view.direction, width, drawn, (wider) => tried(layoutStructure(view, wider, run)))
      return success({ geometry: freeze(drawn.geometry), fit })
    }
    const drawn: Arrangement = await arrange(view, width, run)
    messages(view, drawn.geometry)
    const fit = () => fitOf(view.direction, width, drawn, (wider) => tried(arrange(view, wider, run)))
    return success({ geometry: freeze(drawn.geometry), fit })
  } catch (cause) {
    if (cause instanceof LayoutError) {
      const edge = cause.link && view.edges.find((e) => e.id === cause.link)
      const range = ((edge || view) as { range?: Span } | undefined)?.range
      return failure(cause.code ?? 'E_LAYOUT', cause.message, cause.repair, {
        ...(range && { range }),
        ...(cause.cause !== undefined && { cause: cause.cause }),
      })
    }
    return failure(
      'E_LAYOUT',
      'Layout failed while placing this graph.',
      'Check the graph or report this failure.',
      { cause },
    )
  }

}

/** A width that can't hold the drawing is an answer here. The drawing itself already succeeded. */
async function tried(arrangement: Promise<Arrangement>): Promise<Arrangement | undefined> {
  try {
    return await arrangement
  } catch (error) {
    if (error instanceof LayoutError) return
    throw error
  }
}
