import { paintScene, relayColors, type HostColors } from '../color/author.js'
import { failure, freeze, success, type Diagnostic, type Diagram, type Result, type View } from '../contract.js'
import { windowFor } from '../render/window.js'
import type { Fit } from '../layout/fit.js'
import { place, type Placement } from '../layout/place.js'
import { createPlacer, type Placer } from '../layout/placer.js'
import { isLarge } from '../layout/size.js'
import { canBorrow } from '../picture/draw.js'
import { parse, toView } from '../source/index.js'
import { account } from '../story/account.js'
import { stateAccount } from '../story/state-account.js'
import { validateScene } from '../payload/index.js'

/** Large flowcharts and every other type use one phone width, scrolling when needed. */
const onePhoneWidth = (view: View) => !!view.type || isLarge(view)

/** Fit a phone, or take the narrowest layout that works and let the drawing scroll in its own region. */
async function phoneLayout(parsed: View, wide: Result<Placement>, width: number, run: Placer) {
  // Even when a phone borrows a wider slot, it ignores spacing meant for a wide page.
  const spaced = parsed.spacers?.length || parsed.edges.some((edge) => edge.length)
  const phone = spaced ? drawnOnly(parsed) : parsed
  for (const slot of onePhoneWidth(parsed) ? [328] : [328, 480, 688]) {
    const result = await place(phone, slot, 'phone', run)
    if (result.ok) return result
    // A phone can run out of room for wrapped labels. Borrow the wide drawing only at a readable size.
    if (parsed.picture && wide.ok && !canBorrow(wide.value.geometry.picture!, parsed.picture)) return result
  }
  // The engine can fail at one width and not at another, so what the wide page has is always good enough.
  const borrowed = spaced ? await place(phone, width, 'wide', run) : wide
  return borrowed.ok ? borrowed : wide
}

/** Finalize a resolved graph after boundary identities and child counts are available. */
export async function prepare(parsed: View, width = 1088): Promise<Result<Diagram>> {
  const prepared = await prepareFitted(parsed, width)
  return prepared.ok ? success(prepared.value.scene) : prepared
}

/** A prepared view, with what its author should hear about its colors. */
interface Prepared {
  /** Painted, with the author's own words for the colors still in `styles`. */
  scene: Diagram
  fit: Fit
  warnings: Diagnostic[]
  notes: string[]
}

/** Takes off what only the layout reads. */
function drawnOnly({ spacers, anyDirection, edges, ...view }: View): View {
  return { ...view, edges: edges.map(({ length, ...edge }) => edge) }
}

/** The same, with how the wide drawing fits its column. A phone drawing turns by design. */
export async function prepareFitted(
  parsed: View,
  width = 1088,
  colors: HostColors = relayColors,
): Promise<Result<Prepared>> {
  if (
    !Array.isArray(parsed?.nodes) ||
    !parsed.nodes.length ||
    !Array.isArray(parsed.edges) ||
    !Array.isArray(parsed.groups)
  )
    return failure('E_INPUT', 'Expected a parsed graph.', 'Use a successful parse or a resolved document view.')
  try {
    const projected = toView(parsed)
    if (!projected.ok) return projected
    const view = projected.value
    const run = createPlacer()
    const wide = await place(parsed, width, 'wide', run)
    if (!wide.ok) return wide
    const compact = await phoneLayout(parsed, wide, width, run)
    if (!compact.ok) return compact
    // Keep two layouts on the wire. When trim alone cannot fit a 320px phone with
    // 16px margins, try a narrower composition before accepting local scrolling.
    const drawn = windowFor(view, compact.value.geometry).width
    let phone = compact.value.geometry
    if (!onePhoneWidth(view) && drawn > 288 && drawn <= 328) {
      const narrower = await place(parsed, 288, 'wide', run)
      if (narrower.ok && windowFor(view, narrower.value.geometry).width <= 288)
        phone = narrower.value.geometry
    }
    const { scene, warnings, notes } = paintScene({
      ...drawnOnly(view),
      version: 1,
      metrics: 'system-1',
      layouts: { wide: wide.value.geometry, compact: phone },
      ...(view.type === 'state' ? stateAccount : account)(view),
    }, colors)
    const checked = validateScene(scene)
    if (!checked.ok) return checked
    const kept = view.styles ? { ...checked.value, styles: view.styles } : checked.value
    return success(freeze({ scene: kept, fit: await wide.value.fit(), warnings, notes }))
  } catch (cause) {
    return failure('E_PREPARE', 'Could not prepare this diagram.', 'Check the resolved graph and try again.', {
      cause,
    })
  }
}

/** Compile one Mermaid fence body. The Markdown entry handles complete documents. */
export async function compile(source: string): Promise<Result<Diagram>> {
  if (arguments.length > 1)
    return failure('E_INPUT', 'Unexpected compiler option.', 'Pass only a single graph string.')
  const result = parse(source)
  return result.ok ? prepare(result.value) : result
}
