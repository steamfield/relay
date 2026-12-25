/** Resolves Git parents to places in the drawing, including forks from commits a repeated ID removed. */
import type { GitGraphDocument, GitStatementNode } from '@mermaid-js/diagram-gitgraph/language'
import type { GitCommit, GitModel } from './git-graph-labels.js'

/** Keeps the branch parent first and counts a shared ancestor only once. */
function parentPlaces(
  commit: GitCommit, node: GitStatementNode, drawn: ReadonlyMap<string, number>,
  heads: ReadonlyMap<string, number | undefined>,
): number[] {
  const parents = new Set<number>()
  for (const [i, id] of commit.parents.entries()) {
    const branch = i === 0 ? commit.branch : node.type === 'Merge' ? node.branch.value : undefined
    const place = drawn.get(id) ?? (branch === undefined ? undefined : heads.get(branch))
    if (place !== undefined) parents.add(place)
  }
  return [...parents]
}

/** Tracks each branch's nearest surviving ancestor from the statement where it forks. */
export function parentsOf({ children }: GitGraphDocument, model: GitModel): (number[] | undefined)[] {
  const heads = new Map<string, number | undefined>()
  const drawn = new Map<string, number>()
  const parents: (number[] | undefined)[] = []
  let branch = model.mainBranch
  for (const node of children) {
    if (node.type === 'Branch') {
      heads.set(node.name.value, heads.get(branch))
      branch = node.name.value
    } else if (node.type === 'Checkout') {
      branch = node.branch.value
    } else {
      // Mermaid lists only surviving commits in source order. A replaced one leaves the head where it was.
      const place = parents.length
      const commit = model.commits[place]
      if (node.id !== commit?.astId) continue
      const places = parentPlaces(commit, node, drawn, heads)
      const implicit = place === 0 || (places.length === 1 && places[0] === place - 1)
      parents.push(implicit && commit.parents.length < 2 ? undefined : places)
      heads.set(branch, place)
      drawn.set(commit.id, place)
    }
  }
  return parents
}
