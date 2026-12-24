/** Fits words in the boxes of the types that have them: the topics of a mindmap and the boxes of a timeline. */
import { textWidth } from './mermaid-svg.js'

const inset = 3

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
  const needed = textWidth(lines, size, label[0].includes('font-weight='))
  const scale = (width - 2 * inset) / needed
  if (scale >= 1) return group
  const shift = center * (1 - scale)
  const fit = `translate(${shift.toFixed(3)},0) scale(${scale.toFixed(5)},1)`
  return group.replace('<text ', `<text transform="${fit}" `)
}
