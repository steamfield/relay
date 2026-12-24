/** Finds the commits of a Git graph in Mermaid's drawing, and what Relay writes beside each. */
import { read } from './git-graph-svg.js'

/** What Relay writes beside a commit. */
export interface CommitWords {
  /** Empty for a commit without a label, or when labels are hidden. */
  label: string
  tags: string[]
  /** Whether its author may have asked for no tag, as in `cherry-pick id:"A" tag:""`. */
  canLackTags: boolean
}

/** A commit where Mermaid drew it. */
export interface DrawnCommit {
  label: string
  /** The words on each tag Mermaid drew, in its order: the last is nearest to the commit. */
  tags: string[]
  /** How far down its middle is. */
  y: number
}

const bullet = /<g class="commit-bullet [^>]*? data-id="([^"]*)"[^>]*>(<(?:circle|rect) [^>]*>)/g
const label = /<g data-id="([^"]*)"[^>]*><rect class="commit-label-bkg"/g
const tag = /<polygon class="tag-label-bkg" data-id="([^"]*)"/g

/** @throws If Mermaid drew other tags than this commit has, or no label. */
function matched({ label, tags, canLackTags }: CommitWords, drawnTags: number, hasLabel: boolean): string[] {
  if (label && !hasLabel) throw new Error('Mermaid drew a commit of a Git graph without its label.')
  if (drawnTags === tags.length) return tags
  if (canLackTags && !drawnTags) return []
  throw new Error('Mermaid drew other tags in a Git graph than its commits have.')
}

/**
 * Pairs what Mermaid drew with the commits, which are in the same order.
 *
 * @returns The commits in order, each under its `data-id` as it's written in the drawing.
 * @throws If a commit, a label or a tag has no counterpart.
 */
export function findCommits(svg: string, commits: readonly CommitWords[]): Map<string, DrawnCommit> {
  const labels = new Set([...svg.matchAll(label)].map(([, id]) => id))
  const tags = Map.groupBy([...svg.matchAll(tag)], ([, id]) => id)
  const bullets = [...svg.matchAll(bullet)]
  const found = new Map(bullets.map(([, id, shape], place) => {
    const words = commits[place]
    if (!words) throw new Error('Mermaid drew more commits than a Git graph has.')
    const y = shape.startsWith('<circle') ? read(shape, 'cy') : read(shape, 'y') + read(shape, 'height') / 2
    return [id, { label: words.label, tags: matched(words, tags.get(id)?.length ?? 0, labels.has(id)), y }]
  }))
  if (found.size !== commits.length) throw new Error('Mermaid drew fewer commits than a Git graph has.')
  return found
}
