/** Rounds the boxes of a timeline, centers their words and ends each connector at its last event. */
import type { Arrange, Arrangement } from '../arrangement.js'
import { fitBoxLabel } from './mindmap.js'

const node = /<g class="timeline-node [^"]+" data-id="([^"]+)"[^>]*>.*?<\/g>/gs
const background = /<path class="node-bkg" d="([^"]+)"([^>]*)\/>/
const periodLine = /<g class="lineWrapper" data-id="per:(\d+)">(.*?)<\/g>/gs
const axis = /<g class="lineWrapper"><line [^>]*\/><path class="arrowhead" [^>]*\/><\/g>/
const baseline = / y="([-\d.]+)"/g
const round = (n: number) => Number(n.toFixed(3))

/**
 * The first move starts at bottom left, the first curve goes round the top left, and the last
 * line ends at bottom right.
 * @throws {Error} If Mermaid changed the outline.
 */
function boxOf(group: string) {
  const [, path, paint] = background.exec(group) ?? []
  const corners = path && /^M([-\d.]+),([-\d.]+)L[^Q]+Q[-\d.]+,([-\d.]+) .*L([-\d.]+),[-\d.]+Z$/.exec(path)
  if (!corners) throw new Error('Missing timeline box.')
  const [, left, bottom, top, right] = corners.map(Number)
  const width = round(right - left)
  const height = round(bottom - top)
  const rect = `<rect x="${left}" y="${top}" width="${width}" height="${height}" rx="5"${paint}/>`
  return { left, top, bottom, rect }
}

/**
 * Moves the label as a whole. A styled run on the same line has no baseline of its own.
 * @throws {Error} If there is text without a baseline.
 */
function centered(group: string, middle: number, size: number) {
  const lines = [...group.matchAll(baseline)].map((match) => Number(match[1]))
  if (!lines.length) {
    if (group.includes('<text')) throw new Error('Missing timeline baseline.')
    return group
  }
  const shift = middle + 0.35 * size - (lines[0] + lines.at(-1)!) / 2
  return group.replace(baseline, (_, y) => ` y="${round(Number(y) + shift)}"`)
}

/** @throws {Error} If the connector has no line or no arrowhead. */
function endAt(line: string, top: number | undefined) {
  const connector = /^(<line [^>]* y2=")[-\d.]+("[^>]*\/>)(<path class="arrowhead" [^>]*\/>)$/.exec(line)
  if (!connector) throw new Error('Missing timeline connector.')
  return top === undefined ? '' : connector[1] + top + connector[2]
}

/**
 * Cuts off the empty margin before the first box and the space the discarded arrows occupied.
 * @throws {Error} If the drawing has no view box or horizontal axis.
 */
function crop(svg: string, time: string, left: number, bottom: number) {
  const view = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) [\d.]+"/.exec(svg)
  const y = / y1="([-\d.]+)"/.exec(time)
  if (!view || !y) throw new Error('Missing timeline axis or view box.')
  const x = left - 10
  const width = round(Number(view[1]) + Number(view[3]) - x)
  const height = Math.ceil(Math.max(bottom, Number(y[1])) + 10 - Number(view[2]))
  return svg.replace(time, time.replace(' x1="0"', ` x1="${x}"`))
    .replace(view[0], `viewBox="${x} ${view[2]} ${width} ${height}"`)
}

/**
 * When time runs across, only the time axis keeps its arrow. Down the page each event has its own arrow.
 * @throws {Error} If Mermaid's groups don't match the timeline.
 */
function adjust(svg: string) {
  const size = Number(/^<svg [^>]* font-size="([\d.]+)"/.exec(svg)?.[1])
  const time = axis.exec(svg)?.[0]
  if (!size || !time) throw new Error('Missing timeline font size or axis.')
  let left = Infinity
  let bottom = -Infinity
  let periods = 0
  const lastEvent = new Map<string, number>()
  const boxes = svg.replace(node, (group, id: string) => {
    const box = boxOf(group)
    left = Math.min(left, box.left)
    bottom = Math.max(bottom, box.bottom)
    if (id.startsWith('per:')) periods++
    const event = /^ev:(\d+)\./.exec(id)
    if (event) lastEvent.set(event[1], box.top)
    const rounded = centered(group, (box.top + box.bottom) / 2, size).replace(background, box.rect)
    return fitBoxLabel(rounded, size)
  })
  if (!periods || boxes.includes('class="node-bkg"')) throw new Error('Missing timeline periods or boxes.')
  if (!time.includes(' x1="0"')) return boxes
  let lines = 0
  const joined = boxes.replace(periodLine, (_, id, line) => {
    lines++
    return endAt(line, lastEvent.get(id))
  })
  if (lines !== periods) throw new Error('Missing timeline period connectors.')
  return crop(joined, time, left, bottom)
}

/** Keeps the author's direction on a wide page when it fits. A phone always reads down, in larger text that shrinks. */
export const arrangeTimeline: Arrange = ({ source }, mode) => {
  const down = (fontSize: number): Arrangement => ({
    source: source.replace(/^(\s*)timeline(?:[ \t]+(?:LR|TD)\b)?/i, '$1timeline TD'),
    sizes: { fontSize }, adjust,
  })
  return mode === 'phone' ? [down(24)] : [{ sizes: { fontSize: 15 }, adjust }, down(15), down(24)]
}
