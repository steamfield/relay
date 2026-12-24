/** Identifies runs and individual fences across revisions of one document. */
import type { Article } from './render.js'

function identity(article: Article) {
  return article.roots.map((root) => {
    const first = root.views[0].fence.start
    const index = article.document.blocks.findIndex((b) => b.range.start === first)
    const source = article.document.markdown.slice(first, root.views.at(-1)!.fence.end)
    return { index, source, path: root.path, ties: root.ties }
  })
}

/** Match unchanged runs before considering a same-slot edit. Never pick among ambiguous duplicates. */
export function matches(previous: Article | undefined, next: Article) {
  const old = previous ? identity(previous) : []
  const fresh = identity(next)
  const aligned = previous?.document.blocks.length === next.document.blocks.length
  const unique = (list: typeof old, source: string) => list.filter((r) => r.source === source).length === 1
  const used = new Set<number>()
  const result = fresh.map(({ index, source, path }) => {
    let prior = -1
    if (unique(old, source) && unique(fresh, source)) prior = old.findIndex((r) => r.source === source)
    else if (aligned) prior = old.findIndex((r) => r.index === index && r.source === source && r.path === path)
    if (prior >= 0) used.add(prior)
    return prior
  })
  return fresh.map(({ index, path, ties }, i) => {
    // An unnamed run that moved can have another generated address, so its figure has to be built again.
    if (result[i] >= 0) {
      const prior = result[i]
      const sameSource = old[prior].path === path
      return { prior, sameSource, reusable: sameSource && old[prior].ties === ties }
    }
    const prior = aligned ? old.findIndex((r) => r.index === index && r.path === path) : -1
    return { prior: used.has(prior) ? -1 : prior, sameSource: false, reusable: false }
  })
}

/** Finds a single edited fence whose last good drawing can still be shown. */
export function editedSlot(previous: Article | undefined, next: Article) {
  if (!previous || previous.document.blocks.length !== next.document.blocks.length) return -1
  const before = previous.document
  const after = next.document
  const index = after.blocks.findIndex((b, i) => before.blocks[i].body !== b.body)
  if (index < 0) return before.markdown === after.markdown ? null : -1
  const old = before.blocks[index],
    block = after.blocks[index]
  if (
    !block.closed ||
    !old.closed ||
    block.marker !== old.marker ||
    before.markdown.slice(0, old.range.start) !== after.markdown.slice(0, block.range.start) ||
    before.markdown.slice(old.range.end) !== after.markdown.slice(block.range.end)
  )
    return -1
  return index
}
