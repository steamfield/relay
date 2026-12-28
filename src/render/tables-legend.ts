/** Explains the marks, the lines and the author's colors that a diagram of tables or classes uses, under the map. */
import { endsOf, type Diagram, type Edge } from '../contract.js'
import { messageLine } from '../outline.js'
import { keyMeanings, lineMeanings, memberMeanings, relationWords, visibilities } from '../table-words.js'
import { text } from './text.js'
import { authorEntry, wrap } from './legend.js'
import { fill, type Color, type Plates } from './plates.js'
import { relationEnd, relationGap, relationLine } from './relation-ends.js'
import { keyMark, memberStyle, visibilityMark, visibleRows } from './rows.js'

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
const visibilityRoom = { public: 131, private: 100, protected: 164, package: 218 }
const memberRoom = { methods: 107, abstract: 219, static: 128 }
const relationRoom = {
  triangle: { solid: 83, dotted: 54 },
  diamond: { solid: 69, dotted: 69 },
  'hollow-diamond': { solid: 80, dotted: 80 },
  open: { solid: 96, dotted: 35 },
}
const firstRow = 16
const rowHeight = 30
const lastRow = 34
const between = 20

function drawnRows(view: Diagram, layout: 'wide' | 'compact') {
  const parts = new Map(view.nodes.map((n) => [n.id, n]))
  return view.layouts[layout].boxes.flatMap((box) => visibleRows(parts.get(box.id)!, box))
}

function keyEntries(view: Diagram, layout: 'wide' | 'compact', p: Plates['ordinary']): Entry[] {
  const rows = drawnRows(view, layout)
  const used = new Set(rows.flatMap(({ keys = [] }) => keys))
  return (['primary', 'foreign', 'unique'] as const).filter((key) => used.has(key)).map((key) => ({
    sample: keyMark(key, 0, 3, p.stroke), words: keyMeanings[key], wordsAt: 24, room: keyRoom[key],
  }))
}

/** A small table or class, 30 by 20 px. */
function tableSample({ ordinary: p, look: { print, ground, corner, line } }: Plates, color?: Color) {
  return print.draw({
    tag: 'rect', geometry: `width="30" height="20" rx="${corner.sample}"`, box: { x: 0, y: 0, w: 30, h: 20 },
    size: 'sample', by: 4, color, face: p.face, line: { color: p.stroke, weight: line.rest }, edge: true,
  }, ground)
}

/** A dashed line needs explaining only beside a solid one. */
function lineEntries({ edges }: Diagram, plates: Plates): Entry[] {
  const { ordinary: p, look } = plates
  const used = new Set<Edge['style']>(edges.map(({ style }) => style))
  if (!used.has('solid')) return []
  return (['solid', 'dotted'] as const).filter((style) => used.has(style)).map((style) => ({
    sample: relationLine('M0 10H30', style, p.stroke, look.link), words: lineMeanings[style], wordsAt: 40,
    room: lineRoom[style],
  }))
}

function memberEntries(view: Diagram, layout: 'wide' | 'compact', plates: Plates): Entry[] {
  const { ordinary: p, look } = plates
  const rows = drawnRows(view, layout)
  const hasPlate = view.layouts[layout].boxes.some(({ sections = [] }) => sections.some(({ plate }) => plate))
  const plate =
    // Only a part has a face that a page looks for.
    tableSample(plates).replace(' class="face"', '') +
    `<rect x="3" y="8" width="24" height="9" rx="${look.corner.row / 2}" ${fill(p.tint)}/>`
  const marks = (['public', 'private', 'protected', 'package'] as const)
    .filter((visibility) => rows.some((row) => row.visibility === visibility))
    .map((visibility) => ({
      sample: visibilityMark(visibility, 2, 15, p.muted), words: visibilities[visibility].meaning,
      wordsAt: 22, room: visibilityRoom[visibility],
    }))
  const styles = (['abstract', 'static'] as const).filter((style) => rows.some((row) => row[style])).map((style) => ({
    sample: text('abc', 0, 15, p.ink, 400, 13, memberStyle({ [style]: true })), words: memberMeanings[style],
    wordsAt: 34, room: memberRoom[style],
  }))
  const methods = { sample: plate, words: memberMeanings.methods, wordsAt: 40, room: memberRoom.methods }
  return [...(hasPlate ? [methods] : []), ...marks, ...styles]
}

/** Names each mark that has no words of Relay's on its link. Its end is on the right, so it reads the same way. */
function relationEntries({ edges }: Diagram, plates: Plates): Entry[] {
  const { ordinary: p, look } = plates
  const unnamed = edges.filter(({ relation }) => !relation).flatMap((edge) => {
    const { from, to } = endsOf(edge)
    return [from, to].map((end) => ({ end, style: edge.style }))
  })
  const found = new Map<string, Entry>()
  for (const end of ['triangle', 'diamond', 'hollow-diamond', 'open'] as const)
    for (const style of ['solid', 'dotted'] as const) {
      const words = relationWords[end][style]
      // A diamond says the same with either line.
      if (found.has(words) || !unnamed.some((mark) => mark.end === end && mark.style === style)) continue
      const line = relationLine(`M0 10H${30 - relationGap(end)}`, style, p.stroke, look.link)
      const tip = relationEnd(end, { x: 30, y: 10 }, { x: 0, y: 10 }, plates)
      found.set(words, { sample: line + tip, words, wordsAt: 40, room: relationRoom[end][style] })
    }
  return [...found.values()]
}

function entriesOf(view: Diagram, layout: 'wide' | 'compact', plates: Plates) {
  if (view.type === 'class') return [...memberEntries(view, layout, plates), ...relationEntries(view, plates)]
  const entries = [...keyEntries(view, layout, plates.ordinary), ...lineEntries(view, plates)]
  if (view.nodes.some((n) => !n.paint?.fill))
    entries.unshift({ sample: tableSample(plates, plates.ordinary.store), words: 'keeps data', wordsAt: 40, room: 70 })
  return entries
}

/** Lists only what this drawing uses. The words at each end of a link between tables already explain its marks. */
export function tablesLegend(
  view: Diagram, layout: 'wide' | 'compact', plates: Plates, left: number, top: number, width: number,
): { markup: string; height: number } {
  const p = plates.ordinary
  const shown = entriesOf(view, layout, plates)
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
    const entry = authorEntry(label, paint, p, false, available, plates.look)
    add(entry.markup, entry.size)
    y += entry.extra
  }
  return { markup: `<g data-legend="">${markup}</g>`, height: y + lastRow }
}
