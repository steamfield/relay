/** How a mindmap is drawn: how wide its topics are, and thinner branches than Mermaid's. */
import { rowWidth } from '../../layout/type.mjs'
import type { Arrange, Arrangement } from '../arrangement.js'

const measuredSize = 13
const inset = 3

/**
 * Gives every branch the same weight, including those next to the root.
 * @throws {Error} If Mermaid changed the shape or stroke of a branch.
 */
function thinBranches(svg: string) {
  const topics = svg.match(/<g class="mindmap-node /g)?.length
  let edges = 0
  const drawing = svg.replace(/<path [^>]* class="edge [^>]*\/>/g, (path) => {
    if (!/ stroke-width="[\d.]+"/.test(path)) throw new Error('Missing mindmap branch width.')
    edges++
    return path.replace(/ stroke-width="[\d.]+"/, ' stroke-width="2"')
  })
  if (edges + 1 !== topics) throw new Error('Missing mindmap topics or branches.')
  return drawing
}

/**
 * Fits the longest line in a topic or timeline box without changing its height.
 * A reader's system font can be wider than Mermaid's, especially on long unbroken words.
 * Only a positioned span starts a new line.
 */
export function fitBoxLabel(group: string, size: number): string {
  const rect = /<rect x="([-\d.]+)" [^>]* width="([\d.]+)"/.exec(group)
  const circle = /<circle cx="([-\d.]+)" [^>]* r="([\d.]+)"/.exec(group)
  const label = /<text [^>]*>(.*?)<\/text>/s.exec(group)
  if (!label || (!rect && !circle)) return group
  const width = rect ? Number(rect[2]) : 2 * Number(circle![2])
  const center = rect ? Number(rect[1]) + width / 2 : Number(circle![1])
  const lines = label[1].replace(/<tspan [^>]* y="[^"]+"[^>]*>/g, '\n').replace(/<[^>]*>/g, '')
    .replace(/&(?:lt|gt|amp|quot|apos);/g, '&')
  const needed = rowWidth(lines, label[0].includes('font-weight=')) * size / measuredSize
  const scale = (width - 2 * inset) / needed
  if (scale >= 1) return group
  const shift = center * (1 - scale)
  const fit = `translate(${shift.toFixed(3)},0) scale(${scale.toFixed(5)},1)`
  return group.replace('<text ', `<text transform="${fit}" `)
}

const topicsAt = (fontSize: number, maxNodeWidth: number): Arrangement => ({
  sizes: { fontSize }, options: { maxNodeWidth },
  adjust: (svg) => thinBranches(svg).replace(
    /<g class="mindmap-node [^>]*>.*?<\/g>/gs, (group) => fitBoxLabel(group, fontSize),
  ),
})

/** Tries narrower topics before letting a wide map scroll. */
export const arrangeMindmap: Arrange = ({ options }, mode) => {
  if (mode === 'phone') return [topicsAt(13, 120)]
  const width = Number(options.maxNodeWidth ?? 200)
  return width === 120 ? [topicsAt(15, width)] : [topicsAt(15, width), topicsAt(15, 120)]
}
