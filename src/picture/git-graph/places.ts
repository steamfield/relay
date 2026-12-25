/** Places a Git graph across the page, with a row for each branch. */
import type { Picture, PictureData } from '../../contract.js'
import { labels, nameOf, type Block } from './labels.js'

/** The history with its parent positions already resolved. */
export type History = Extract<PictureData, { kind: 'gitGraph' }>

/** A label, branch name or version centered at a place. */
export type Caption = Block & {
  x: number
  y: number
  lane: number
  kind: 'name' | 'tag' | 'label'
  muted?: boolean
  leftAligned?: boolean
}

/** Assigns each commit to a branch and a step in time. */
export function steps(data: History, options: Picture['options'], down: boolean) {
  const depths: number[] = []
  const nodes = data.commits.map((commit, i) => {
    const parents = commit.parents ?? (i ? [i - 1] : [])
    const lane = data.branches.indexOf(commit.branch)
    const depth = options.parallelCommits && !down ? Math.max(-1, ...parents.map(p => depths[p])) + 1 : i
    depths.push(depth)
    return { commit, parents, lane, depth, x: 0, y: 0, shift: 0, room: 0, forks: false, ...labels(commit, options, down) }
  })
  for (const [i, parent] of nodes.entries()) {
    const source = parent.commit.merges && nodes[parent.parents[1]]
    for (const side of [-1, 1]) {
      const onSide = (node: { lane: number }) => Math.sign(node.lane - parent.lane) === side
      const forks = nodes.filter(node => node.parents[0] === i && onSide(node))
      let shift = source && onSide(source) ? 24 : 0
      parent.forks ||= forks.length > 0
      // The branch going furthest leaves first, so branches from one commit never cross each other.
      for (const fork of forks.sort((a, b) => side * (b.lane - a.lane))) {
        fork.shift = shift
        parent.room = Math.max(parent.room, shift)
        shift += 24
      }
    }
  }
  return nodes
}

/** A commit and the space for what the reader sees beside it. */
export type Step = ReturnType<typeof steps>[number]

function extent(step: Step, turn: boolean) {
  const { label, tags } = step
  const reach = label && turn ? (label.width + label.height) / Math.SQRT2 : 0
  const labelSpace = label && turn ? label.height / Math.SQRT2 : (label?.width ?? 0) / 2
  const half = Math.max(14, ...tags.map(tag => tag.width / 2), labelSpace)
  return { left: half, right: Math.max(half, reach), labelHeight: reach || label?.height || 0 }
}

function forkSpace(parent: Step, lane: number, turn: boolean) {
  const below = parent.lane > 0 && parent.lane < lane
  const space = below && (parent.label || parent.tags.length) ? extent(parent, turn).right + 32 : 20
  return space + parent.room
}

// The next commit on a row waits until every branch has left, or a branch would seem to start after it.
function afterForks(parent: Step, left: number, turn: boolean) {
  if (!parent.forks) return 0
  return forkSpace(parent, parent.lane + 1, turn) - 20 + (parent.lane ? Math.max(20, left + 12) : 20)
}

function columns(nodes: Step[], names: (Block | undefined)[], turn: boolean, gap: number) {
  const previous = new Map<number, Step>()
  const levels: number[] = []
  for (const step of [...nodes].sort((a, b) => a.depth - b.depth)) {
    const { lane, depth, parents } = step
    const { left } = extent(step, turn)
    const last = previous.get(lane)
    const name = !last && names[lane]
    const parent = nodes[parents[0]]
    const start = parent ? levels[parent.depth] + forkSpace(parent, lane, turn) : 10
    const plateEnd = name ? start + name.width + 12 : 0
    const forkEnd = parent && parent.lane !== lane ? start + 8 : 0
    const end = last ? levels[last.depth] + extent(last, turn).left : 4
    const waits = last ? levels[last.depth] + afterForks(last, left, turn) : 0
    levels[depth] = Math.max(levels[depth] ?? 0, waits, depth ? levels[depth - 1] + gap : 0,
      forkEnd, end + left + 8, plateEnd + 14, name && step.label ? plateEnd + left : 0)
    previous.set(lane, step)
  }
  for (const node of nodes) node.x = levels[node.depth]
  const right = nodes.map(node => node.x + extent(node, turn).right)
  return Math.max(...right, ...names.map(n => n ? n.width + 10 : 0)) + 12
}

// A turned line occupies a diagonal strip. Only its part over the tag can push the tag away.
function tagOffset(row: Step[], node: Step, tag: Block, offset: number) {
  for (const other of row.toReversed()) {
    if (!other.label || other === node) continue
    const dx = node.x - other.x
    const reach = extent(other, true).labelHeight
    const half = tag.width / 2 + 5
    if (dx + half < 0 || dx - half > reach) continue
    const thickness = other.label.height / Math.SQRT2
    const start = 20 + dx - half - thickness
    const end = 20 + Math.min(reach, dx + half + thickness)
    if (offset + tag.height > start - 5 && offset < end + 5) offset = end + 5
  }
  return offset
}

function rowCaptions(row: Step[], turn: boolean) {
  const captions: Caption[] = []
  let height = 22
  for (const node of row) {
    const { x, lane, label, tags } = node
    let offset = 20
    if (label) {
      const reach = extent(node, turn).labelHeight
      captions.push({ ...label, kind: 'label', lane, x: x + (turn ? reach / 2 : 0), y: offset + reach / 2 })
      offset += reach + 6
    }
    for (const tag of tags) {
      if (turn) offset = tagOffset(row, node, tag, offset)
      captions.push({ ...tag, kind: 'tag', lane, x, y: offset + tag.height / 2 })
      offset += tag.height + 6
    }
    height = Math.max(height, offset)
  }
  return { captions, height }
}

function rows(nodes: Step[], names: (Block | undefined)[], turn: boolean) {
  const captions: Caption[] = []
  let bottom = 0
  for (const [lane, name] of names.entries()) {
    const row = nodes.filter(node => node.lane === lane)
    const { captions: items, height } = rowCaptions(row, turn)
    const y = lane ? bottom + 32 : height + 12
    bottom = y + (lane ? Math.max(60, height) : 60)
    if (name) {
      const first = row[0]
      const parent = first && nodes[first.parents[0]]
      const x = parent ? (parent.x + forkSpace(parent, lane, turn) - 20 + first.x) / 2 : 10 + name.width / 2
      captions.push({ ...name, kind: 'name', lane, x, y })
    }
    for (const node of row) node.y = y
    for (const item of items) captions.push({ ...item, y: y + (lane ? item.y : -item.y) })
  }
  return { captions, height: bottom, turn, nodes }
}

/** Tries level words before turning them, leaving room for all the plates in either case. */
export function acrossPlaces(data: History, options: Picture['options'], width: number) {
  const nodes = steps(data, options, false)
  const names = data.branches.map(name => options.showBranches === false ? undefined : nameOf(name, false))
  for (const turn of options.rotateCommitLabel === false ? [false] : [false, true]) {
    if (columns(nodes, names, turn, 44) > width) continue
    let low = 44
    let high = 110
    while (low < high) {
      const gap = Math.ceil((low + high) / 2)
      if (columns(nodes, names, turn, gap) <= width) low = gap
      else high = gap - 1
    }
    columns(nodes, names, turn, low)
    return { ...rows(nodes, names, turn), width }
  }
}
