/** Lays out one resolved view and says how its drawing fits the column. */
import { failure, freeze, success } from '../contract.js'
import type { Geometry, Result, Span, View } from '../contract.js'
import { LayoutError } from './error.js'
import { layout as arrange } from './layout.mjs'
import type { Fit } from './fit.js'
import { messages } from './messages.js'
import { validateGraph } from './input.js'

export interface Placement {
  geometry: Geometry
  fit: Fit
}

/** Place an already resolved graph once, retaining a useful location on route failure. */
export async function place(view: View, width: number): Promise<Result<Placement>> {
  try {
    validateGraph(view)
    const { geometry, fit }: Placement = await arrange(view, width)
    messages(view, geometry)
    return success(freeze({ geometry, fit }))
  } catch (cause) {
    if (cause instanceof LayoutError) {
      const edge = cause.link && view.edges.find((e) => e.from + '>' + e.to === cause.link)
      const range = ((edge || view) as { range?: Span } | undefined)?.range
      return failure('E_LAYOUT', cause.message, cause.repair, {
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
