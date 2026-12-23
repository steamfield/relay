/** Measures a part that lists rows under its name: fields and methods. */
import type { Box, Part, PlacedRow, Row, Section } from '../contract.js'
import { drawnRows, fewestMethods } from '../table-words.js'
import { measure, minimumWidth } from './measure.mjs'
import { measureBox, nameWidth, rowWidth, wordWidth, wrapRow } from './type.mjs'

/** How wide a table is, and how wide it can get for a name with its type. */
export const [tableWidth, widestTable] = [230, 300]
/** From one row to the next. */
const pitch = 22
/** From the outline to the names, and to the types at the right. */
const inset = 14
/** What each key mark takes, and the gap after the last one. */
const [keyWidth, afterKeys] = [18, 3]
const visibilityRoom = 15
/** Space before the methods plate, from its top to the first baseline and from the last to its bottom. */
const plate = { afterTitle: 6, afterFields: 12, first: 20, bottom: 11, inset: 6 }
/** A long run of wide letters can be drawn a little wider than it's measured. */
const lineSlack = 2
/** Between a name and its type. */
const beside = 12
/** The baseline of the name, and the lines under it. */
const titleY = 27
const [nameLine, subtitleLine] = [20, 18]
const [toFirstRow, underLastRow] = [26, 13]
/** The line that says what the part opens. */
const insideLine = 28

const isStrong = ({ keys }: Row) => !!keys?.includes('primary')

/** Leaves at least three places for methods, unless there are fewer of them. */
function drawnIn(sections: Section[]) {
  let remaining = drawnRows
  return sections.map(({ rows }, i) => {
    const reserved = Math.min(fewestMethods, sections[i + 1]?.rows.length ?? 0)
    const drawn = rows.slice(0, remaining - reserved)
    remaining -= drawn.length
    return drawn
  })
}

/** Where the names in a part start, so that they line up whatever keys each row has. */
function namesAt(rows: Row[]) {
  if (rows.some(({ visibility }) => visibility)) return inset + visibilityRoom
  const most = Math.max(0, ...rows.map(({ keys }) => keys?.length ?? 0))
  return inset + (most && most * keyWidth + afterKeys)
}

/** The width of the round part at the end of a lollipop, which keeps its words whole. */
const roundWidth = (part: Part) => Math.min(tableWidth, Math.max(minimumWidth, wordWidth(part)))

/** The least that a table's rows make it, whatever its name is. */
export function rowsTableWidth(part: Part): number {
  if (part.shape === 'round') return roundWidth(part)
  const drawn = drawnIn(part.sections ?? []).flat()
  const start = namesAt(drawn)
  const rows = drawn.map((row) =>
    start + rowWidth(row.name, isStrong(row)) + (row.type ? beside + rowWidth(row.type) : 0) + inset)
  return Math.min(widestTable, Math.max(tableWidth, ...rows))
}

/** The width a table takes when there is room: its name and every drawn row on one line, up to a limit. */
export const naturalTableWidth = (part: Part): number =>
  part.shape === 'round' ? roundWidth(part) : Math.min(widestTable, Math.max(rowsTableWidth(part), nameWidth(part)))

/** Places rows from a first baseline down. A type that doesn't fit beside its name goes under it. */
function placeRows(rows: Row[], first: number, start: number, width: number) {
  let y = first
  const placed = rows.map((row): PlacedRow => {
    const lines = wrapRow(row.name, width - start - inset - lineSlack, isStrong(row))
    const at = { y, lines }
    y += lines.length * pitch
    if (!row.type) return at
    const nameEnd = start + rowWidth(row.name, isStrong(row))
    if (lines.length === 1 && nameEnd + beside + rowWidth(row.type) + inset <= width) return { ...at, type: [row.type] }
    const type = wrapRow(row.type, width - 2 * inset - lineSlack)
    const typeY = y
    y += type.length * pitch
    return { ...at, typeY, type }
  })
  return { placed, next: y }
}

/** Sizes a table of this width around its name, its subtitle and at most ten of its rows. */
export function measureTable(part: Part, width: number): Box {
  if (part.shape === 'note' || part.shape === 'round')
    return { ...measure(part, new Map(), part.shape === 'round' ? roundWidth(part) : width), x: 0, y: 0 }
  // Rows and what the part opens are placed here, not by the usual measuring.
  const { lines, subtitle } = measureBox({ ...part, inside: null, rows: [] }, new Map(), width)
  const sections = part.sections ?? []
  const drawn = drawnIn(sections)
  const start = namesAt(drawn.flat())
  const title = titleY + nameLine * (lines.length - 1) + subtitleLine * subtitle.length
  let last = title + toFirstRow - pitch
  const placedSections = sections.map((section, i) => {
    const methods = section.kind === 'methods'
    const top = last + (i ? plate.afterFields : plate.afterTitle)
    const first = methods ? top + plate.first : title + toFirstRow
    const { placed, next } = placeRows(drawn[i], first, start, width)
    const count = section.rows.length - placed.length
    last = count ? next : next - pitch
    return {
      rows: placed,
      ...(methods && { plate: { y: top, h: last + plate.bottom - top } }),
      ...(count && { more: { y: next, count } }),
    }
  })
  const bottom = placedSections.at(-1)?.plate ? plate.bottom + plate.inset : underLastRow
  const h = last + bottom + (part.inside ? insideLine : 0)
  return {
    id: part.id, x: 0, y: 0, w: width, h, titleY, lines, subtitle, detailY: h, details: [], rows: [],
    ...(sections.length && { sections: placedSections }),
  }
}
