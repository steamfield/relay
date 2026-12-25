/** Draws a mindmap: a topic in the middle with its branches around it, or a list where that is too wide. */
import type { Column, DrawPicture } from '../drawing/contract.js'
import { drawingOf } from '../drawing/elements.js'
import { list } from './list.js'
import { markup } from './markup.js'
import { sides } from './sides.js'
import { tree, type Topic } from './tree.js'

function layout(root: Topic, column: Column) {
  if (column.mode === 'wide') {
    const count = root.children.length
    const both = sides(root, Math.ceil(count / 2))
    if (both.width <= column.width) return both
    const right = sides(root, count)
    if (right.width <= column.width) return right
  }
  return list(root)
}

/**
 * Draws a mindmap as a tree or an indented list at reading size.
 * @throws {Error} For another kind of picture.
 */
export const drawMindmap: DrawPicture = (picture, column) => {
  if (picture.data.kind !== 'mindmap') throw new Error('Expected mindmap topics.')
  const root = tree(picture.data.topics, picture.options)
  const { places, width, height } = layout(root, column)
  return drawingOf(width, height, markup(picture, places))
}
