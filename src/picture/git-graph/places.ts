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
}

/** Assigns each commit to a branch and a step in time. */
export function steps(data: History, options: Picture['options'], down: boolean) {
  const depths: number[] = []
  return data.commits.map((commit, i) => {
    const parents = commit.parents ?? (i ? [i - 1] : [])
    const lane = data.branches.indexOf(commit.branch)
    const depth = options.parallelCommits && !down ? Math.max(-1, ...parents.map(p => depths[p])) + 1 : i
    depths.push(depth)
    return { commit, parents, lane, depth, x: 0, y: 0, ...labels(commit, options, down) }
  })
}

/** A commit and the space for what the reader sees beside it. */
export type Step = ReturnType<typeof steps>[number]

function extent(step: Step, turn: boolean) {
  const { label, tags } = step
  const reach = label && turn ? (label.width + label.height) / Math.SQRT2 : 0
  const labelSpace = label && turn ? label.height / Math.SQRT2 : (label?.width ?? 0) / 2
  const half = Math.max(14, ...tags.map(tag => tag.width / 2), labelSpace)
  const tagHeight = tags.reduce((sum, tag) => sum + tag.height + 6, 0)
  return { left: half, right: Math.max(half, reach), labelHeight: reach || label?.height || 0, tagHeight }
}

function forkSpace(parent: Step, lane: number, turn: boolean) {
  const below = parent.lane > 0 && parent.lane < lane
  return below && (parent.label || parent.tags.length) ? extent(parent, turn).right + 28 : 20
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
    const end = last ? levels[last.depth] + extent(last, turn).left : 4
    levels[depth] = Math.max(levels[depth] ?? 0, depth ? levels[depth - 1] + gap : 0,
      end + left + 8, plateEnd + 14, name && step.label ? plateEnd + left : 0)
    previous.set(lane, step)
  }
  for (const node of nodes) node.x = levels[node.depth]
  const right = nodes.map(node => node.x + extent(node, turn).right)
  return Math.max(...right, ...names.map(n => n ? n.width + 10 : 0)) + 12
}

function rows(nodes: Step[], names: (Block | undefined)[], turn: boolean) {
  const captions: Caption[] = []
  let bottom = 0
  for (const [lane, name] of names.entries()) {
    const row = nodes.filter(node => node.lane === lane)
    const sizes = row.map(node => extent(node, turn))
    const tallest = Math.max(0, ...sizes.map(size => size.labelHeight))
    const height = Math.max(22, ...sizes.map(size => 20 + (turn ? tallest : size.labelHeight) + size.tagHeight))
    const y = lane ? bottom + 32 : height + 12
    bottom = y + (lane ? Math.max(60, height) : 60)
    if (name) {
      const first = row[0]
      const parent = first && nodes[first.parents[0]]
      const x = parent ? (parent.x + forkSpace(parent, lane, turn) - 20 + first.x) / 2 : 10 + name.width / 2
      captions.push({ ...name, kind: 'name', lane, x, y })
    }
    for (const node of row) {
      node.y = y
      const { x, label, tags } = node
      const sign = lane ? 1 : -1
      let offset = 20
      if (label) {
        const reach = turn ? (label.width + label.height) / Math.SQRT2 : label.height
        captions.push({ ...label, kind: 'label', lane,
          x: x + (turn ? reach / 2 : 0), y: y + sign * (offset + reach / 2) })
        offset += reach + 6
      }
      if (turn) offset = 26 + tallest
      for (const tag of tags) {
        captions.push({ ...tag, kind: 'tag', lane, x, y: y + sign * (offset + tag.height / 2) })
        offset += tag.height + 6
      }
    }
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
