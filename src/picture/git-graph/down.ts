/** Places a Git graph down the page, with a row for each commit. */
import type { Picture } from '../../contract.js'
import { nameOf } from './labels.js'
import { steps, type Caption, type History, type Step } from './places.js'

function beside(node: Step, x: number, name?: string) {
  const { label, tags, lane, muted } = node
  const captions: Caption[] = []
  if (label) {
    captions.push({ ...label, kind: 'label', lane, muted, leftAligned: true, x: x + label.width / 2, y: 0 })
    x += label.width + 16
  }
  if (name) {
    const plate = nameOf(name, true)
    captions.push({ ...plate, kind: 'name', lane, x: x + plate.width / 2, y: 0 })
    x += plate.width + 20
  }
  const stack = tags.reduce((sum, tag) => sum + tag.height + 6, 0)
  let top = 3 - stack / 2
  for (const tag of tags) {
    captions.push({ ...tag, kind: 'tag', lane, x: x + tag.width / 2, y: top + tag.height / 2 })
    top += tag.height + 6
  }
  const height = Math.max(42, stack + 4, ...captions.map(item => item.height + 10))
  return { captions, height }
}

/** Puts one change on each row, reversing the rows for a history that runs up the page. */
export function downPlaces(data: History, options: Picture['options'], column: number) {
  const nodes = steps(data, options, true)
  const captions: Caption[] = []
  const names = new Set(options.showBranches === false ? [] : data.branches)
  const left = 14 + data.branches.length * 36
  let height = 8
  for (const node of nodes) {
    const branch = node.commit.branch
    const row = beside(node, left, names.delete(branch) ? branch : undefined)
    node.x = 20 + node.lane * 36
    node.y = height + row.height / 2
    for (const item of row.captions) captions.push({ ...item, y: node.y + item.y })
    // Keep a full stretch of ink between the last crossing and the next dot.
    height += row.height + Math.max(0, node.room + 32 - row.height / 2 - 21)
  }
  if (data.direction === 'BT') {
    for (const node of nodes) node.y = height + 8 - node.y
    for (const item of captions) item.y = height + 8 - item.y
  }
  for (const name of names) {
    const block = nameOf(name, true)
    captions.push({ ...block, kind: 'name', lane: data.branches.indexOf(name),
      x: 10 + block.width / 2, y: height + block.height / 2 })
    height += block.height + 12
  }
  const width = Math.max(column, left, ...captions.map(item => item.x + item.width / 2 + 12))
  return { nodes, captions, width, height: height + 16, turn: false }
}
