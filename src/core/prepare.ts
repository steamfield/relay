import { failure, freeze, success, type Diagram, type Result, type View } from '../contract.js'
import { windowFor } from '../render/window.js'
import { layout } from '../layout/index.js'
import { parse, toView } from '../source/index.js'
import { account } from '../story/account.js'
import { validateScene } from '../payload/index.js'

/** Fit a phone, or take the narrowest layout that works and let the drawing scroll in its own region. */
async function phoneLayout(parsed: View, wide: Awaited<ReturnType<typeof layout>>) {
  for (const slot of [328, 480, 688]) {
    const result = await layout(parsed, slot)
    if (result.ok || result.diagnostics.some((d) => d.cause)) return result
  }
  return wide
}

/** Finalize a resolved graph after boundary identities and child counts are available. */
export async function prepare(parsed: View, width = 1088): Promise<Result<Diagram>> {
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
    const wide = await layout(parsed, width)
    if (!wide.ok) return wide
    const compact = await phoneLayout(parsed, wide)
    if (!compact.ok) return compact
    // Keep two layouts on the wire. When trim alone cannot fit a 320px phone with
    // 16px margins, try a narrower composition before accepting local scrolling.
    const drawn = windowFor(view, compact.value).width
    let phone = compact.value
    if (drawn > 288 && drawn <= 328) {
      const narrower = await layout(parsed, 288)
      if (narrower.ok && windowFor(view, narrower.value).width <= 288) phone = narrower.value
      else if (!narrower.ok && narrower.diagnostics.some((d) => d.cause)) return narrower
    }
    const scene: Diagram = {
      ...view,
      version: 1,
      metrics: 'system-1',
      layouts: { wide: wide.value, compact: phone },
      ...account(view),
    }
    const checked = validateScene(scene)
    return checked.ok ? success(freeze(checked.value)) : checked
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
