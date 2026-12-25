/** Draws a Git graph: a track for each branch and a dot for each commit. */
import type { DrawPicture } from '../drawing/contract.js'

export const drawGitGraph: DrawPicture = (picture) => {
  throw new Error('not implemented: drawGitGraph ' + picture.kind)
}
