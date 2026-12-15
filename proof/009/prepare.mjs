/** Compile each width once. Player and explorer consume only prepared records. */
import { layout } from './geometry/layout.mjs'
import { SourceError } from './contract.mjs'

/** Produce a cloneable table, preserving working views when a layout fails.
 * @throws {Error} On an unexpected engine failure.
 */
export async function prepare(roots, width) {
  const cache = new Map()
  const records = []
  for (const root of roots) {
    for (const view of root.views) {
      const key = JSON.stringify([view.direction, view.nodes, view.edges, view.groups, view.story])
      if (!cache.has(key)) {
        const start = performance.now()
        try {
          const geometry = await layout(view, width)
          cache.set(key, { geometry, ms: performance.now() - start })
        } catch (error) {
          if (!(error instanceof SourceError)) throw error
          cache.set(key, { error: error.diagnostic, ms: performance.now() - start })
        }
      }
      records.push({ root: root.id, path: view.path, ...cache.get(key) })
    }
  }
  return records
}
