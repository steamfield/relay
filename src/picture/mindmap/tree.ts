/** Turns the topics of a mindmap into a tree, each with its words wrapped and its plate measured. */
import type { Picture, PictureData } from '../../contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'
import type { Point } from '../drawing/path.js'
import type { Area } from '../drawing/print.js'

type MapData = Extract<PictureData, { kind: 'mindmap' }>

/** A topic measured for its plate, with its children in source order. */
export interface Topic {
  children: Topic[]
  depth: number
  scale: number
  lines: string[]
  size: number
  weight: number
  width: number
  height: number
}

/** A plate and the route from its parent, empty for the middle topic. */
export interface Place extends Area {
  topic: Topic
  link: Point[]
}

/** Reads the indentation once, carrying the branch color down to every descendant. */
export function tree(topics: MapData['topics'], options: Picture['options']): Topic {
  const path: Topic[] = []
  let branch = 0
  for (const { depth, name } of topics) {
    if (depth === 1) branch++
    const index = options.colorBy === 'depth' ? depth : branch
    const scale = index ? (index - 1) % 11 + 1 : 0
    const size = depth < 2 ? 15 : 14
    const weight = depth < 2 ? 600 : 500
    const lines = wrapped(name, Number(options.maxNodeWidth ?? 200), size, weight)
    const width = Math.ceil(Math.max(...lines.map(line => wordsWidth(line, size, weight)))) + 24
    const height = 32 + Math.ceil((lines.length - 1) * 1.3 * size)
    path[depth] = { children: [], depth, scale, lines, size, weight, width, height }
    if (depth) path[depth - 1].children.push(path[depth])
  }
  return path[0]
}
