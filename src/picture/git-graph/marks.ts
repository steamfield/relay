/** Writes what stands on the tracks: commits, names, labels and tags. */
import type { Picture, PictureCommit } from '../../contract.js'
import { element, words } from '../drawing/elements.js'
import { dot, layers, namedPlate } from '../drawing/print.js'
import { pair } from '../drawing/path.js'
import { rolesOf, wordsOn } from '../drawing/roles.js'
import type { Caption } from './places.js'

/** Resolves the branch colors in drawing order, including branches beyond Mermaid's eight. */
export function colorsOf(picture: Picture) {
  const role = rolesOf(picture)
  const fill = (lane: number) => lane < 8 ? role('git' + lane) : 'fill' + (lane + 1)
  const name = (lane: number) => lane < 8 ? role('gitBranchLabel' + lane) : 'ink'
  return { role, fill, name }
}

type Colors = ReturnType<typeof colorsOf>

/** Prints the change and any marks inside its outline. */
export function mark(x: number, y: number, fill: string, commit: Partial<PictureCommit>) {
  const box = { x: x - 9, y: y - 9, width: 18, height: 18 }
  const print = layers('dot', fill)
  // What stands inside the outline is a sign of its own, so it has no print.
  const ink = { fill: 'none', stroke: 'stroke', 'stroke-width': 1.5 }
  let body = commit.highlighted ?
    element('rect', { ...box, fill: 'face', print: print.face }) +
    element('rect', { ...box, fill, print: print.color, transform: 'translate(3,3)' }) +
    element('rect', { ...box, ...ink, 'stroke-width': 1.25, print: print.line }) : dot(x, y, 9, fill)
  if (commit.merges) body += element('circle', { cx: x, cy: y, r: 5, ...ink, fill: 'face' })
  // An author's branch can be too dark for the outline's color. A merge has a light middle.
  const cross = fill.startsWith('own') && !commit.merges ? wordsOn(fill) : ink.stroke
  if (commit.reversed) body += element('path', { ...ink, stroke: cross,
    d: 'M' + pair(x - 4, y - 4) + 'L' + pair(x + 4, y + 4) + 'M' + pair(x - 4, y + 4) + 'L' + pair(x + 4, y - 4) })
  return body
}

/** Draws a price-tag outline with a hole at the pointed end. */
export function tag(x: number, y: number, width: number, height: number, { role }: Colors) {
  const right = x + width
  const bottom = y + height
  const middle = y + height / 2
  const stroke = role('tagLabelBorder')
  const fill = role('tagLabelBackground')
  const print = layers('sample', fill).line
  const points = [pair(x, middle), pair(x + 10, y), pair(right, y), pair(right, bottom), pair(x + 10, bottom)]
  return element('polygon', { points: points.join(' '), fill, stroke, 'stroke-width': 1.25, print }) +
    element('circle', { cx: x + 9, cy: middle, r: 1.6, fill: stroke })
}

/** Prints a name, tag or commit label over its own ground. */
export function caption(item: Caption, colors: Colors, main: number, turned: boolean) {
  const { x, y, width, height, lane, lines, size, weight, kind } = item
  const area = { x: x - width / 2, y: y - height / 2, width, height }
  const { role } = colors
  let ground = ''
  let color = item.muted ? 'muted' : role('commitLabelColor')
  if (kind === 'name') {
    color = colors.name(lane)
    const dark = lane === main && !color.startsWith('own')
    return namedPlate(area, lines, colors.fill(lane), dark ? 'dark' : 'filled',
      { size, weight, color: dark ? 'onPlate' : color })
  } else if (kind === 'tag') {
    ground = tag(area.x, area.y, width, height, colors)
    color = role('tagLabelColor')
  } else {
    const fill = role('commitLabelBackground')
    if (fill !== 'paper') ground = element('rect', { ...area, fill })
  }
  const baseline = y + size * (0.35 - (lines.length - 1) * 0.65)
  const left = item.leftAligned ? area.x : x + (kind === 'tag' ? 5 : 0)
  const body = ground + words(lines, left, baseline,
    { size, weight, color, anchor: item.leftAligned ? 'start' : 'middle' })
  return turned && kind === 'label' ?
    element('g', { transform: 'rotate(' + (lane ? 45 : -45) + ',' + pair(x, y) + ')' }, body) : body
}
