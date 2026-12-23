/** Measures a part that lists rows under its name: a table with its fields. */
import type { Box, Part, PlacedRow, Row, Section } from '../contract.js'
import { drawnRows } from '../table-words.js'
import { measureBox, nameWidth, rowWidth, wrapRow } from './type.mjs'

/** How wide a table is, and how wide it can get for a name with its type. */
export const [tableWidth, widestTable] = [230, 300]
/** From one row to the next. */
const pitch = 22
/** From the outline to the names, and to the types at the right. */
const inset = 14
/** What each key mark takes, and the gap after the last one. */
const [keyWidth, afterKeys] = [18, 3]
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
const drawnIn = ({ rows }: Section) => rows.slice(0, drawnRows)

/** Where the names in a part start, so that they line up whatever keys each row has. */
function namesAt(sections: Section[]) {
  const most = Math.max(0, ...sections.flatMap(drawnIn).map(({ keys }) => keys?.length ?? 0))
  return inset + (most && most * keyWidth + afterKeys)
}

/** The width a table takes when there is room: its name and every drawn row on one line, up to a limit. */
export function naturalTableWidth(part: Part): number {
  const sections = part.sections ?? []
  const start = namesAt(sections)
  const rows = sections.flatMap(drawnIn).map((row) =>
    start + rowWidth(row.name, isStrong(row)) + (row.type ? beside + rowWidth(row.type) : 0) + inset)
  return Math.min(widestTable, Math.max(tableWidth, nameWidth(part), ...rows))
}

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
  // Rows and what the part opens are placed here, not by the usual measuring.
  const { lines, subtitle } = measureBox({ ...part, inside: null, rows: [] }, new Map(), width)
  const sections = part.sections ?? []
  const start = namesAt(sections)
  let next = titleY + nameLine * (lines.length - 1) + subtitleLine * subtitle.length + toFirstRow
  const placedSections = sections.map((section) => {
    const { placed, next: after } = placeRows(drawnIn(section), next, start, width)
    const count = section.rows.length - placed.length
    next = after + (count ? pitch : 0)
    return { rows: placed, ...(count && { more: { y: after, count } }) }
  })
  const h = next - pitch + underLastRow + (part.inside ? insideLine : 0)
  return {
    id: part.id, x: 0, y: 0, w: width, h, titleY, lines, subtitle, detailY: h, details: [], rows: [],
    ...(sections.length && { sections: placedSections }),
  }
}
