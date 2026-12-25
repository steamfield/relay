/** Places the slices, their shares and the rows of the key at reading size. */
import { numbers } from '../numbers.js'
import type { Picture, PictureData } from '../../contract.js'
import type { Column } from '../drawing/contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'
import { sharesOf, shareText } from './shares.js'

type Pie = Extract<PictureData, { kind: 'pie' }>
const turn = 2 * Math.PI
const gap = 40
const sampleSpace = 48
const padding = 12

interface Cut {
  start: number
  end: number
  share: number
}

/** Places a share in the middle of its slice, or nowhere when it would touch a cut or an edge. */
function labelOf({ start, end, share }: Cut, percent: string, radius: number, hole: number, distance: number) {
  if (share < 0.01) return
  const middle = (start + end) / 2
  const [x, y] = [Math.cos(middle), Math.sin(middle)]
  const half = wordsWidth(percent, 15, 600) / 2
  const reach = (angle: number) => Math.abs(Math.cos(angle)) * half + Math.abs(Math.sin(angle)) * 10
  const depth = reach(middle)
  if (distance + depth >= radius || (hole && distance - depth <= hole)) return
  // Both cuts of a slice over half are behind the middle of the pie, as its label sees it.
  const clearance = distance * Math.sin((end - start) / 2)
  const isClear = end - start > Math.PI
    ? share === 1 || distance >= depth
    : [start, end].every((cut) => reach(cut + Math.PI / 2) <= clearance)
  return isClear ? { x: x * distance, y: y * distance, percent } : undefined
}

function slicesOf(data: Pie, options: Picture['options'], radius: number, hole: number) {
  if (!data.slices.some(({ value }) => value > 0)) throw new Error('The pie has no positive slice.')
  const shares = sharesOf(data.slices.map(({ value }) => value))
  const middleOfRing = (radius + hole) / 2
  const distance = options.textPosition === undefined
    ? Math.max(0.64 * radius, middleOfRing)
    : Number(options.textPosition) * radius
  let angle = -Math.PI / 2
  return data.slices.map(({ name, value }, i) => {
    const share = shares[i]
    const start = angle
    const end = (angle += share * turn)
    const middle = (start + end) / 2
    const move = options.highlightSlice === name ? 10 : 0
    const percent = shareText(share)
    const label = labelOf({ start, end, share }, percent, radius, hole, distance)
    return {
      start, end, dx: move * Math.cos(middle), dy: move * Math.sin(middle),
      visible: share >= 0.01, full: share === 1, label,
      name, percent: label ? '' : percent,
      value: data.showsValues ? numbers([value])[0] : '',
    }
  })
}

type Slices = ReturnType<typeof slicesOf>

function keyOf(slices: Slices, available: number) {
  const values = Math.max(...slices.map(slice => slice.value ? wordsWidth(slice.value, 14) + 20 : 0))
  const room = Math.max(80, available - sampleSpace - values)
  let width = 0
  let height = 0
  const rows = slices.map(({ name, percent, value }) => {
    const share = percent ? wordsWidth(percent, 15) : 0
    const lines = name ? wrapped(name, room, 15, 600) : ['']
    const widths = lines.map(line => line ? wordsWidth(line, 15, 600) + 10 : 0)
    // The share follows the last line of the name, or has a line of its own when that is full.
    if (share && widths.at(-1)! + share > room) {
      lines.push('')
      widths.push(0)
    }
    const y = height
    const after = widths.at(-1)!
    height += gap + (lines.length - 1) * 20
    width = Math.max(width, share && after + share, ...widths.map(one => one - 10))
    return { lines, y, percent, after, value }
  })
  return { rows, width: Math.ceil(sampleSpace + width + values), height: height - 16 }
}

/** Places a key in the hole, alongside the pie or on a row of its own. */
function positions(size: number, key: ReturnType<typeof keyOf>, column: Column, hole: number,
  place: Picture['options']['legendPosition']) {
  const wide = column.mode === 'wide'
  const centered = wide && place === 'center' && Math.hypot(key.width, key.height) / 2 + padding <= hole
  const beside = wide && !centered && place !== 'top' && place !== 'bottom' &&
    size + gap + key.width + 4 <= column.width
  if (beside) {
    const height = Math.max(size, key.height + 8)
    const left = place === 'left'
    return {
      width: size + gap + key.width + 4, height,
      cx: size / 2 + (left ? key.width + gap : 0), cy: height / 2,
      x: left ? 4 : size + gap, y: (height - key.height) / 2,
    }
  }
  const top = wide && place === 'top'
  const width = Math.max(size, key.width + 8)
  return {
    width, height: centered ? size : size + 32 + key.height,
    cx: width / 2, cy: size / 2 + (top ? key.height + 28 : 0),
    x: centered ? (width - key.width) / 2 : 4,
    y: centered ? (size - key.height) / 2 : top ? 4 : size + 24,
  }
}

/**
 * Measures the pie for this column, including space for the offset print and any highlighted slice.
 * @throws {Error} When no slice has a positive value.
 */
export function pieLayout(data: Pie, options: Picture['options'], column: Column) {
  const inset = padding + (options.highlightSlice !== undefined ? 10 : 0)
  const radius = column.mode === 'wide' ? 112 : Math.max(90, Math.min(112, column.width / 2 - inset))
  const hole = radius * Number(options.donutHole ?? 0)
  const size = 2 * (radius + inset)
  const slices = slicesOf(data, options, radius, hole)
  const key = keyOf(slices, Math.max(size, column.width) - 8)
  return { slices, key, radius, hole, ...positions(size, key, column, hole, options.legendPosition) }
}
