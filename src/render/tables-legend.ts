/** Explains the key marks, the lines and the author's colors that a diagram of tables uses, under the map. */
import type { Diagram, Edge } from '../contract.js'
import { messageLine } from '../outline.js'
import { keyMeanings, lineMeanings } from '../table-words.js'
import { text } from './ink.js'
import { authorEntry, wrap } from './legend.js'
import type { Plates } from './plates.js'
import { relationLine } from './relation-ends.js'
import { keyMark, visibleRows } from './rows.js'

interface Entry {
  sample: string
  words: string
  /** Where the words start, from the left of the sample. */
  wordsAt: number
  /** Room for the words in a wide system font at 13 px. */
  room: number
}

const keyRoom = { primary: 106, foreign: 151, unique: 111 }
const lineRoom = { solid: 215, dotted: 136 }
const firstRow = 16
const rowHeight = 30
const lastRow = 34
const between = 20

function keyEntries(view: Diagram, layout: 'wide' | 'compact', p: Plates['ordinary']): Entry[] {
  const parts = new Map(view.nodes.map((n) => [n.id, n]))
  const rows = view.layouts[layout].boxes.flatMap((box) => visibleRows(parts.get(box.id)!, box))
  const used = new Set(rows.flatMap(({ keys = [] }) => keys))
  return (['primary', 'foreign', 'unique'] as const).filter((key) => used.has(key)).map((key) => ({
    sample: keyMark(key, 0, 3, p.stroke), words: keyMeanings[key], wordsAt: 24, room: keyRoom[key],
  }))
}

/** A dashed line needs explaining only beside a solid one. */
function lineEntries({ edges }: Diagram, p: Plates['ordinary']): Entry[] {
  const used = new Set<Edge['style']>(edges.map(({ style }) => style))
  if (!used.has('solid')) return []
  return (['solid', 'dotted'] as const).filter((style) => used.has(style)).map((style) => ({
    sample: relationLine('M0 10H30', style, p.stroke), words: lineMeanings[style], wordsAt: 40, room: lineRoom[style],
  }))
}

/** Lists only what this drawing uses. The words at each end of a link already explain its marks. */
export function tablesLegend(
  view: Diagram, layout: 'wide' | 'compact', { ordinary: p }: Plates, left: number, top: number, width: number,
): { markup: string; height: number } {
  const shown = [...keyEntries(view, layout, p), ...lineEntries(view, p)]
  const colors = view.legend ?? []
  if (!shown.length && !colors.length) return { markup: '', height: 0 }
  // It starts under the left edge of the first part.
  const margin = layout === 'compact' ? 4 : 14
  const available = width - 2 * margin
  let x = margin, y = firstRow, markup = ''
  function add(content: string, size: number) {
    if (x > margin && x + size > width - margin) {
      x = margin
      y += rowHeight
    }
    markup += `<g transform="translate(${left + x} ${top + y})">${content}</g>`
    x += size + between
  }
  for (const { sample, words, wordsAt, room } of shown) {
    const lines = wordsAt + room > available ? wrap(words, available - wordsAt) : [words]
    const drawn = lines.map((line, i) => text(line, wordsAt, 15 + i * messageLine, p.heading)).join('')
    add(sample + drawn, Math.min(wordsAt + room, available))
    y += (lines.length - 1) * messageLine
  }
  if (shown.length && colors.length) {
    x = margin
    y += rowHeight
  }
  for (const { label, paint } of colors) {
    const entry = authorEntry(label, paint, p, false, available)
    add(entry.markup, entry.size)
    y += entry.extra
  }
  return { markup: `<g data-legend="">${markup}</g>`, height: y + lastRow }
}
