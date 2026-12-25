/** Measures the names, labels and tags of a Git graph. */
import { oneLine, type Picture, type PictureCommit } from '../../contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'

function measure(text: string, size: number, weight: number, padding: number, down: boolean, limit = 160) {
  const lines = down ? wrapped(text, limit, size, weight) : [text]
  const width = Math.max(...lines.map(line => wordsWidth(line, size, weight))) + padding
  return { lines, width, height: Math.ceil(lines.length * size * 1.3), size, weight }
}

/** A block of type with space for its surround. */
export type Block = ReturnType<typeof measure>

/** Measures a branch name inside a plate. */
export function nameOf(name: string, down: boolean) {
  const block = measure(name, 15, 600, 24, down)
  return { ...block, height: block.height + 12 }
}

/** Measures the words and tags that belong to one commit. */
export function labels(commit: PictureCommit, options: Picture['options'], down: boolean) {
  const { id, message, copies, merges } = commit
  const muted = !id && !message && !copies && !!merges
  const text = id || message || (down && merges ? 'Merge ' + merges : '')
  const label = options.showCommitLabel === false || !text ? undefined :
    measure(oneLine(text), Number(options.commitLabelFontSize ?? 13), 400, 0, down)
  const versions = copies && !commit.tags.length ? ['Copy of ' + copies] : commit.tags
  const tags = versions.map(tag => {
    const block = measure(tag, Number(options.tagLabelFontSize ?? 13), 500, 24, down, 240)
    return { ...block, height: block.height + 6 }
  })
  return { label, tags, muted }
}
