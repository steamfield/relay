/** Selects plain sources and assigns fixed, balanced drawing orders to authors. */
import { createHash } from 'node:crypto'

const sources = {
  checkout: ['Product.md', 'First use'],
  rr: ['Scenarios.md', 'A. rr holds the hosts'],
  billing: ['Scenarios.md', 'C. The invoice is archived but delivery fails'],
}

// A fixed shuffle of all permutations. Each author starts one place later,
// so each position occurs once or twice per comparison and twice per author.
const permutations = ['201', '102', '021', '120', '012', '210']

/**
 * Lists the requested comparisons in presentation order.
 * @throws {Error} When the command line does not select a known graph and width.
 */
export function comparisons(args) {
  const cases = Object.entries(sources).flatMap(([graph, [file, heading]]) =>
    [360, 1120].map(width => ({ graph, width, file, heading })))
  if (!args.length) return cases
  const selected = cases.find(({ graph, width }) => args[1] === `${graph}.${width}`)
  if (args.length === 2 && args[0] === '--only' && selected) return [selected]
  throw new Error('Expected --only <checkout|rr|billing>.<360|1120> or no arguments.')
}

/**
 * Extracts the first graph in the named section without story commands.
 * @throws {Error} When the section has no plain graph.
 */
export function plainGraph(markdown, heading) {
  const section = markdown.split(`\n## ${heading}\n`)[1]?.split('\n## ')[0]
  const fence = section?.match(/```mermaid\n([\s\S]*?)\n```/)?.[1]
  const source = fence?.split('\n').filter(line => !line.trimStart().startsWith('%%@')).join('\n').trim()
  if (!source) throw new Error(`Missing graph under "${heading}".`)
  return source
}

/** Returns a stable opaque image name for one drawing. */
export function imageId(graph, width, renderer) {
  return createHash('sha256').update(`${graph}.${width}.${renderer}`).digest('hex').slice(0, 16)
}

/** Builds the public schedule using only graph names, widths and image IDs. */
export function ballots(groups) {
  return Array.from({ length: 5 }, (_, author) => groups.map(({ graph, width, ids }, index) => {
    const order = permutations[(author + index) % permutations.length]
    return { graph, width, ids: [...order].map(position => ids[position]) }
  }))
}
