/** Draws the rows a part lists under its name. */
import type { Box, Part, PlacedRow, Row } from '../contract.js'
import { moreRows, visibilities } from '../table-words.js'
import { text } from './text.js'
import { lines } from './parts.js'
import { fill, stroke, type Color } from './plates.js'

type Key = NonNullable<Row['keys']>[number]
type Visibility = NonNullable<Row['visibility']>

const inset = 14
/** From one key mark to the next in a row. */
const keyPitch = 18
/** Between the last key mark and the names. */
const afterKeys = 3
/** From a visibility mark to the names. */
const visibilityRoom = 15
/** From the outline of a part to the plate behind its rows. */
const plateInset = 6
/** From the top of a key mark to the baseline of its row. */
const keyRise = 11.5

const keyPaths: Record<Key, string> = {
  primary: 'M1.5 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M7.5 8H15 M11.5 8V11 M14.5 8V11',
  foreign: 'M0.5 8H8 M5.5 5L8.5 8L5.5 11 M10.5 4H15.5V12H10.5Z',
  unique: 'M2 8a6 6 0 1 0 12 0a6 6 0 1 0 -12 0 M6.6 6.4L8.4 5V11',
}

/** Draws what a key means as a small icon, 14 px across, on the map and in the legend. */
export function keyMark(key: Key, x: number, y: number, color: Color) {
  return (
    `<path transform="translate(${x} ${y}) scale(.875)" d="${keyPaths[key]}" fill="none" ${stroke(color)} ` +
    'stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>'
  )
}

/** The rows of a part that have a place in the drawing. The text version has them all. */
export function visibleRows(n: Part, box: Box): Row[] {
  return (box.sections ?? []).flatMap(({ rows }, i) => n.sections![i].rows.slice(0, rows.length))
}

/** The colors of the rows on one ground. */
export interface RowInks {
  ink: Color
  muted: Color
  mark: Color
}
interface Look extends RowInks {
  /** Where the names start, past the widest group of marks in the part. */
  nameX: number
  /** Where the types end. */
  typeX: number
}

/** Draws who can use a member, in the part and in the legend. */
export const visibilityMark = (visibility: Visibility, x: number, y: number, color: Color) =>
  text(visibilities[visibility].mark, x, y, color, 600)

/** How the name of an abstract or a shared member is written, in the part and in the legend. */
export const memberStyle = ({ abstract, static: shared }: Pick<Row, 'abstract' | 'static'>) =>
  [abstract && 'font-style="italic"', shared && 'text-decoration="underline"'].filter(Boolean).join(' ')

function drawRow(row: Row, { y, lines: name, type = [], typeY = y }: PlacedRow, look: Look) {
  const { keys = [], visibility } = row
  const marks = keys.map((key, i) => keyMark(key, inset + i * keyPitch, y - keyRise, look.mark)).join('')
  return (
    marks +
    (visibility ? visibilityMark(visibility, inset, y, look.muted) : '') +
    lines(name, look.nameX, y, look.ink, keys.includes('primary') ? 650 : 400, 13, memberStyle(row)) +
    lines(type, look.typeX, typeY, look.muted, 400, 13, 'text-anchor="end"')
  )
}

/** Where the names in a part start. One mark moves them all, so they line up. */
function nameStart(rows: Row[]) {
  const mostKeys = Math.max(0, ...rows.map(({ keys = [] }) => keys.length))
  if (mostKeys) return inset + mostKeys * keyPitch + afterKeys
  return rows.some(({ visibility }) => visibility) ? inset + visibilityRoom : inset
}

const pitch = 22
const aboveBaseline = 15

function rowPlate(width: number, y: number, h: number, corner: number, color: Color) {
  return `<rect x="${plateInset}" y="${y}" width="${width}" height="${h}" rx="${corner}" ${fill(color)}/>`
}

/** Consecutive key fields share a plate, including any lines below their names. */
function keyPlates(fields: Row[], rows: PlacedRow[], width: number, corner: number, color: Color) {
  let markup = ''
  for (let i = 0; i < rows.length; i++) {
    if (!fields[i].keys?.length) continue
    const first = rows[i].y
    while (i + 1 < rows.length && fields[i + 1].keys?.length) i++
    const last = rows[i]
    const bottom = last.typeY === undefined
      ? last.y + last.lines.length * pitch
      : last.typeY + last.type!.length * pitch
    markup += rowPlate(width, first - aboveBaseline, bottom - first, corner, color)
  }
  return markup
}

/**
 * Draws the visible rows, keeping Relay's inks on key and method plates.
 * @param corner - The radius of a plate.
 */
export function sectionRows(n: Part, box: Box, onFace: RowInks, onPlate: RowInks, tint: Color, corner: number) {
  const place = { nameX: nameStart(visibleRows(n, box)), typeX: box.w - inset }
  const width = box.w - 2 * plateInset
  const onGround = { ...place, ...onPlate }
  return (box.sections ?? []).map(({ plate, rows, more }, i) => {
    const fields = n.sections![i].rows
    const look = plate ? onGround : { ...place, ...onFace }
    const ground = plate
      ? rowPlate(width, plate.y, plate.h, corner, tint)
      : keyPlates(fields, rows, width, corner, tint)
    const content = rows.map((placed, j) => {
      const field = fields[j]
      return drawRow(field, placed, field.keys?.length ? onGround : look)
    }).join('')
    return ground + content + (more ? text(moreRows(more.count), look.nameX, more.y, look.muted) : '')
  }).join('')
}
