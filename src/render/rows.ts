/** Draws the rows a part lists under its name. */
import type { Box, Part, PlacedRow, Row } from '../contract.js'
import { moreRows } from '../table-words.js'
import { text } from './ink.js'
import { lines } from './parts.js'
import { stroke, type Color } from './plates.js'

type Key = NonNullable<Row['keys']>[number]

const inset = 14
/** From one key mark to the next in a row. */
const keyPitch = 18
/** Between the last key mark and the names. */
const afterKeys = 3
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

interface Look {
  /** Where the names start, past the widest group of key marks in the part. */
  nameX: number
  /** Where the types end. */
  typeX: number
  ink: Color
  muted: Color
  mark: Color
}

function drawRow({ keys = [] }: Row, { y, lines: name, type = [], typeY = y }: PlacedRow, look: Look) {
  const marks = keys.map((key, i) => keyMark(key, inset + i * keyPitch, y - keyRise, look.mark)).join('')
  return (
    marks +
    lines(name, look.nameX, y, look.ink, keys.includes('primary') ? 650 : 400) +
    lines(type, look.typeX, typeY, look.muted, 400, 13, 'text-anchor="end"')
  )
}

/** Draws every placed row of a part, and how many each section leaves out. */
export function sectionRows(n: Part, box: Box, colors: Pick<Look, 'ink' | 'muted' | 'mark'>) {
  const mostKeys = Math.max(0, ...visibleRows(n, box).map(({ keys = [] }) => keys.length))
  const nameX = mostKeys ? inset + mostKeys * keyPitch + afterKeys : inset
  const look = { ...colors, nameX, typeX: box.w - inset }
  return (box.sections ?? []).map(({ rows, more }, i) =>
    rows.map((place, j) => drawRow(n.sections![i].rows[j], place, look)).join('') +
    (more ? text(moreRows(more.count), nameX, more.y, look.muted) : ''),
  ).join('')
}
