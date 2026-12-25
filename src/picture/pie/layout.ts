/** Places the slices, their shares and the rows of the key at reading size. */
import type { Picture, PictureData } from '../../contract.js'
import type { Column } from '../drawing/contract.js'
import { wordsWidth, wrapped } from '../drawing/measure.js'

type Pie = Extract<PictureData, { kind: 'pie' }>
const turn = 2 * Math.PI
const gap = 40
const sampleSpace = 48
const padding = 12

// Project the label box onto each cut so even two adjacent shares stay apart.
function fitsBetween(start: number, end: number, half: number, distance: number) {
  if (end - start > Math.PI) return true
  const clearance = distance * Math.sin((end - start) / 2)
  return [start, end].every(angle => Math.abs(Math.sin(angle)) * half + Math.abs(Math.cos(angle)) * 10 <= clearance)
}

function slicesOf(data: Pie, options: Picture['options'], radius: number, hole: number) {
  const values = data.slices.map(slice => slice.value)
  const total = values.reduce((sum, value) => sum + value, 0)
  if (!total) throw new Error('The pie has no positive slice.')
  // Match the table's rounding and divide before adding when the total overflows.
  const scale = Number.isFinite(total) ? 1 : Math.max(...values)
  const sum = values.reduce((sum, value) => sum + value / scale, 0)
  const middleOfRing = (radius + hole) / 2
  const distance = options.textPosition === undefined
    ? Math.max(0.64 * radius, middleOfRing)
    : Number(options.textPosition) * radius
  let angle = -Math.PI / 2
  return data.slices.map(({ name, value }) => {
    const share = value / scale / sum
    const start = angle
    angle += share * turn
    const end = angle
    const middle = (start + end) / 2
    const dx = Math.cos(middle)
    const dy = Math.sin(middle)
    const move = options.highlightSlice === name ? 10 : 0
    const percent = value > 0 && share < 0.01 ? 'under 1%' : Math.round(share * 100) + '%'
    const half = wordsWidth(percent, 15, 600) / 2
    const depth = Math.abs(dx) * half + Math.abs(dy) * 10
    const fits = share >= 0.01 && distance + depth < radius && (!hole || distance - depth > hole) &&
      fitsBetween(start, end, half, distance)
    return {
      start, end, dx: move * dx, dy: move * dy, visible: share >= 0.01, full: share === 1,
      label: fits ? { x: dx * distance, y: dy * distance, percent } : undefined,
      name: fits ? name : (name + ' ' + percent).trimStart(),
      value: data.showsValues ? String(value) : '',
    }
  })
}

type Slices = ReturnType<typeof slicesOf>

function keyOf(slices: Slices, available: number) {
  const values = Math.max(...slices.map(slice => slice.value ? wordsWidth(slice.value, 14) + 20 : 0))
  const room = Math.max(80, available - sampleSpace - values)
  let width = 0
  let height = 0
  const rows = slices.map(({ name, value }) => {
    const lines = wrapped(name, room, 15, 600)
    const y = height
    height += gap + (lines.length - 1) * 20
    width = Math.max(width, ...lines.map(line => wordsWidth(line, 15, 600)))
    return { lines, y, value }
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
