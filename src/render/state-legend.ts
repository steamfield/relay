/** Explains the marks and the author's colors a state diagram uses, under the map. */
import type { Diagram, Mark } from '../contract.js'
import { markMeanings } from '../state-words.js'
import { text } from './text.js'
import { authorEntry } from './legend.js'
import { fill, stroke, type Plates } from './plates.js'
import { drawMark } from './state-marks.js'

/** The order of the entries, each with room for its words in a wide system font at 13 px. */
const wordRoom: [Mark, number][] = [['start', 72], ['end', 64], ['choice', 104], ['fork', 108], ['join', 132]]
/** Where the words start, from the left of the mark. */
const wordsAt = 30
const margin = 14
const firstRow = 16
const rowHeight = 30
const lastRow = 34

/** A split with the links that leave it, or a join with the ones that arrive. A bar alone could be anything. */
function barWithLinks(mark: 'fork' | 'join', { ordinary: p, look }: Plates) {
  const links = `<path d="M2 10H13M17 4H28M17 16H28" fill="none" ${stroke(p.stroke)} stroke-width="${look.link.rest}" stroke-linecap="round"/>`
  const turned = mark === 'join' ? ' transform="translate(30 0) scale(-1 1)"' : ''
  return `<g${turned}>${links}<rect x="13" width="4" height="20" rx="${look.corner.sample / 2}" ${fill(p.stroke)}/></g>`
}

function sample(mark: Mark, plates: Plates) {
  if (mark === 'fork' || mark === 'join') return barWithLinks(mark, plates)
  const size = { start: 14, end: 18, choice: 21 }[mark]
  const corner = 10 - size / 2
  return drawMark(mark, { x: corner, y: corner, w: size, h: size }, plates, plates.ordinary.stroke, true)
}

/**
 * Draw the marks and author colors that appear in this state diagram.
 *
 * @param width - What the page shows. Entries wrap to it.
 */
export function stateLegend(
  view: Diagram,
  plates: Plates,
  left: number,
  top: number,
  width: number,
): { markup: string; height: number } {
  const p = plates.ordinary
  const used = new Set(view.nodes.map((node) => node.mark))
  const shown = wordRoom.filter(([mark]) => used.has(mark))
  const colors = view.legend ?? []
  if (!shown.length && !colors.length) return { markup: '', height: 0 }
  let x = margin, y = firstRow, markup = ''
  function add(content: string, size: number) {
    if (x > margin && x + size > width - margin) {
      x = margin
      y += rowHeight
    }
    markup += `<g transform="translate(${left + x} ${top + y})">${content}</g>`
    x += size + 20
  }
  for (const [mark, room] of shown) {
    // A bar has links on both sides, so its words start further right.
    const words = mark === 'fork' || mark === 'join' ? wordsAt + 8 : wordsAt
    add(sample(mark, plates) + text(markMeanings[mark], words, 15, p.heading), words + room)
  }
  if (shown.length && colors.length) {
    x = margin
    y += rowHeight
  }
  for (const { label, paint } of colors) {
    const entry = authorEntry(label, paint, p, !!view.story, width - 2 * margin, plates.look)
    add(entry.markup, entry.size)
    y += entry.extra
  }
  return { markup: `<g data-legend="">${markup}</g>`, height: y + lastRow }
}
