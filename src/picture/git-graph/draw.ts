/** Draws a Git graph: a track for each branch, a dot for each commit and a key for what the marks mean. */
import type { DrawPicture } from '../drawing/contract.js'
import { drawingOf } from '../drawing/elements.js'
import { key } from '../drawing/key.js'
import { acrossPlaces, type Step } from './places.js'
import { downPlaces } from './down.js'
import { dotted, tracks } from './tracks.js'
import { caption, colorsOf, mark, tag } from './marks.js'

function legend(nodes: Step[], colors: ReturnType<typeof colorsOf>) {
  const entries = []
  const commits = nodes.map(node => node.commit)
  const sample = (type: Parameters<typeof mark>[3]) => mark(13, 10, colors.fill(0), type)
  if (commits.some(c => !c.highlighted && !c.reversed && !c.merges))
    entries.push({ sample: sample({}), words: 'a saved change' })
  if (commits.some(c => c.merges))
    entries.push({ sample: sample({ merges: 'branch' }), words: 'brings a branch in' })
  if (commits.some(c => c.tags.length))
    entries.push({ sample: tag(0, 0, 28, 20, colors), words: 'a named version' })
  if (commits.some(c => c.highlighted))
    entries.push({ sample: sample({ highlighted: true }), words: 'marked by the author' })
  if (commits.some(c => c.reversed))
    entries.push({ sample: sample({ reversed: true }), words: 'undoes a change' })
  if (commits.some(c => c.copies))
    entries.push({ sample: dotted('M0,10L28,10'), words: 'copied from another branch' })
  return entries
}

/**
 * Draws the resolved history across a column or down one row per commit.
 * @throws {Error} If the picture is not a Git graph or a vertical route is missing.
 */
export const drawGitGraph: DrawPicture = (picture, column) => {
  const { data, options } = picture
  if (data.kind !== 'gitGraph') throw new Error('Expected a Git graph.')
  const colors = colorsOf(picture)
  const main = data.branches.indexOf(String(options.mainBranchName ?? 'main'))
  let layout = column.mode === 'wide' && !data.direction ? acrossPlaces(data, options, column.width) : undefined
  let body = layout && tracks(layout.nodes, layout.captions, layout.turn, false, colors.fill)
  if (!layout || body === undefined) {
    layout = downPlaces(data, options, column.width)
    body = tracks(layout.nodes, layout.captions, false, true, colors.fill)
    if (body === undefined) throw new Error('Missing vertical route.')
  }
  const { nodes, captions, width, height, turn } = layout
  for (const node of nodes) body += mark(node.x, node.y, colors.fill(node.lane), node.commit)
  for (const item of captions) body += caption(item, colors, main, turn)
  const guide = key(legend(nodes, colors), 8, height + 8, width - 16)
  return drawingOf(width, height + guide.height + 26, body + guide.markup)
}
