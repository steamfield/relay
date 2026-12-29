/** Finds the view, and the step, that an author or an agent named. */
import { failure, success, type Result } from '../contract.js'
import { readPath, segment } from '../paths.js'
import type { PreparedRoot, PreparedView } from '../publish/prepare.js'
import { nameOf } from './describe.js'
import { summarizeView } from './summary.js'

const nameFor = (view: PreparedView) => nameOf(summarizeView(view))
const lineOf = (view: PreparedView) => 'line ' + view.range.line

function named(views: PreparedView[], wanted: string): Result<PreparedView> {
  const path = (wanted.isWellFormed() ? readPath(wanted) : undefined)?.map(({ id }) => segment(id)).join('.')
  const found = views.filter((view) => [path, wanted].includes(view.scene.path) || lineOf(view) === wanted)
  if (found.length === 1) return success(found[0])
  if (found.length)
    return failure(
      'E_REFERENCE',
      `${found.length} diagrams are called ${wanted}.`,
      `Use the line of the one you mean: ${found.map(lineOf).join(', ')}.`,
    )
  const shared = (view: PreparedView) => views.filter((other) => nameFor(other) === nameFor(view)).length > 1
  const names = views.map((view) => (shared(view) ? lineOf(view) : nameFor(view)))
  return failure(
    'E_REFERENCE',
    `There is no diagram called ${wanted.toWellFormed()}.`,
    names.length ? `Use one of: ${names.join(', ')}.` : 'Check the document. Its report says why nothing was drawn.',
  )
}

/**
 * Returns the view with this name. A path that two views share is refused with the line of each.
 *
 * @param wanted.view - The view's path as an author writes it, or `line 12`. The first view when it's left out.
 * @param wanted.step - The ID of a step the view has to have.
 */
export function chooseView(
  roots: readonly PreparedRoot[], { view, step }: { view?: string; step?: string } = {},
): Result<PreparedView> {
  const views = roots.flatMap((root) => root.views)
  if (view === undefined && !views.length)
    return failure(
      'E_REFERENCE', 'There is no diagram to draw.', 'Check the document. Its report says why nothing was drawn.',
    )
  const chosen = view === undefined ? success(views[0]) : named(views, String(view))
  if (!chosen.ok || step === undefined) return chosen
  const steps = chosen.value.scene.story?.steps.map(({ id }) => id) ?? []
  if (steps.includes(step)) return chosen
  return failure(
    'E_REFERENCE',
    `There is no step called ${String(step).toWellFormed()}.`,
    steps.length ? `Use one of: ${steps.join(', ')}.` : 'This diagram has no steps. Leave the step out.',
  )
}
