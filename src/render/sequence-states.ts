/** Chooses the inks for a sequence moment and draws the states on each participant's line. */
import { textRatio } from '../color/derive.js'
import { contrast, mix } from '../color/value.js'
import type { Diagram, Moment, SequenceGeometry, SequenceItem } from '../contract.js'
import { messageLine } from '../outline.js'
import { marks } from './glyphs.js'
import { dark, light, type Ink } from '../color/ink.js'
import type { DrawnLook } from './look.js'
import { escape } from './text.js'
import { fill, stroke, type Color, type Plates } from './plates.js'

type StateItem = Extract<SequenceItem, { type: 'state' }>
type Label = SequenceGeometry['states'][number]
type Pens = Plates['ordinary']

/** The two inks for marks that won't play and labels that haven't happened yet. */
export interface Quiet {
  line: Color
  words: Color
}

function faded(p: Ink, base: Ink, line: string, words: string) {
  if (p.line === base.line && p.paper === base.paper) return { line, words }
  const stroke = mix(p.line, p.paper, 0.52)
  const target = contrast('#000000', p.paper) > contrast('#ffffff', p.paper) ? '#000000' : '#ffffff'
  for (let i = 0; i < 32; i++) {
    const ink = mix(stroke, target, i / 32)
    if (contrast(ink, p.paper) >= textRatio && contrast(ink, p.face) >= textRatio)
      return { line: stroke, words: ink }
  }
  return { line: stroke, words: target }
}

/** Keeps both modes on the mark so changing mode doesn't need another drawing. */
export function quietInks(view: Diagram, p: Pens): Quiet {
  const palette = view.palette ?? { light, dark }
  const day = faded(palette.light, light, '#b3bdb8', '#6a7772')
  const night = faded(palette.dark, dark, '#4c5c55', '#8fa39a')
  const { mode } = p.line
  function quiet(key: keyof Quiet): Color {
    const shade = { light: day[key], dark: night[key] }
    return { value: shade[mode], token: 'quiet', mode, shade }
  }
  return { line: quiet('line'), words: quiet('words') }
}

function stateLabel(
  { x, y, w, h, lines }: Label, item: StateItem, { print, ground, corner, line }: DrawnLook,
  face: Color, color: Color, ink: Color,
) {
  const solid = item.state === 'waiting' || item.state === 'running'
  const icon = `<path transform="translate(${x + 9} ${y + 7})" d="${marks[item.state]}" ` +
    `${solid ? '' : 'fill="none" '}${stroke(ink)} stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
  const words = lines.map((row, i) => {
    const split = item.detail ? row.indexOf(' · ') : -1
    const weight = i ? 400 : 650
    const body = split < 0 ? escape(row) :
      escape(row.slice(0, split)) + `<tspan font-weight="400">${escape(row.slice(split))}</tspan>`
    return `<text x="${x + 26}" y="${y + 17.5 + i * messageLine}" font-size="13" font-weight="${weight}" ` +
      `${fill(ink)}>${body}</text>`
  })
  const plate = print.draw({
    tag: 'rect', geometry: `x="${x}" y="${y}" width="${w}" height="${h}" rx="${corner.part}"`, box: { x, y, w, h },
    size: 'small', by: 4, face, line: { color, weight: line.rest }, edge: true,
  }, ground)
  // Only a participant has a face that a page looks for.
  return plate.replace(' class="face"', '') + `<g ${fill(ink)}>${icon}</g>` + words.join('')
}

/** Only the last arrival on a participant can still be waiting. On a whole still all waits are visible. */
export function stateLabels(items: Map<string, StateItem>, labels: Label[], moment: Moment, plates: Plates, quiet: Quiet) {
  const { ordinary: p, look } = plates
  const latest = new Map<string, string>()
  for (const key of moment?.states ?? []) latest.set(items.get(key)!.part, key)
  return labels.map((label) => {
    const item = items.get(label.id)!
    if (moment && !moment.states.includes(item.key))
      return stateLabel(label, item, look, p.face, quiet.line, quiet.words)
    if (item.state === 'waiting' && (!moment || latest.get(item.part) === item.key))
      return stateLabel(label, item, look, p.waiting, p.onWaiting, p.onWaiting)
    return stateLabel(label, item, look, p.face, p.stroke, p.ink)
  }).join('')
}
