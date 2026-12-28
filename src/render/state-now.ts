/** Shows where something is in a state diagram: the current states, what waits at a join and what was passed. */
import type { Box, Geometry, Paint, Part, Point, Shade, View } from '../contract.js'
import { textRatio } from '../color/derive.js'
import { contrast } from '../color/value.js'
import { groupsAround, partsWithin } from '../groups.js'
import { arrivedAt, arrivedText } from '../state-words.js'
import type { Frame } from '../story/sample.js'
import { nowWords } from '../story/state-names.js'
import { whereabouts, type Whereabouts } from '../story/states.js'
import { escape, text } from './text.js'
import type { DrawnLook } from './look.js'
import { fill, own, type Color } from './plates.js'

/** How far the blue under a current state is out of register. */
const slip = 6

/** A dot with words after it. The point is the left end of their baseline, dot included. */
function dotted(words: string, { x, y }: Point, color: Color) {
  return `<circle cx="${x + 4.5}" cy="${y - 5}" r="4.5" ${fill(color)}/>` + text(words, x + 14.5, y, color, 650)
}

/** "Now" at the right of a state, on the line of its name. */
export const nowInState = ({ w, titleY }: Box, color: Color) => dotted('Now', { x: w - 52.5, y: titleY }, color)

/** "Now" after the name of a composite state. */
export const nowInHeading = ({ headingX, headingY, headingWidth }: Geometry['groups'][number], color: Color) =>
  dotted('Now', { x: headingX + headingWidth + 11.5, y: headingY }, color)

/** "1 of 2 here" beside a join. The place is relative to the bar, as everything in a part is. */
export const arrivals = ({ w, h }: Box, join: Whereabouts['joins'][number], color: Color) =>
  dotted(arrivedText(join), arrivedAt({ x: 0, y: 0, w, h }), color)

/**
 * The lettering of a current state with a fill of its own. At rest the fill is only at the edge, so the author's
 * lettering was checked on plain paper, and it can be too close to the fill.
 */
export function currentInk(area: Shade, { text }: Paint, ink: Color): Color {
  const on = (background: string, written?: string) =>
    [written, '#000000', '#ffffff'].find((color) => color && contrast(color, background) >= textRatio)!
  return own({ light: on(area.light, text?.light), dark: on(area.dark, text?.dark) }, ink)
}

/** A current state keeps its face, and its dashes when it is someone else's. */
export function currentOutline({ outside, inside }: Part, { w, h }: Box, face: Color, color: Color, look: DrawnLook) {
  const weight = inside ? look.line.opens : look.line.current
  return look.print.draw({
    tag: 'rect', geometry: `width="${w}" height="${h}" rx="14"`,
    box: { x: 0, y: 0, w, h }, size: 'part', by: slip, color, face, edge: true, current: true,
    authored: face.token === 'own',
    line: { color, weight, dash: outside ? '5 4' : undefined },
  }, look.ground)
}

/**
 * Lists the composite states that say "Now" in their heading, because nothing in them can. One with a start has
 * no room for it and doesn't need it. While something moves inside, it is between two states.
 */
export function currentHeadings({ nodes, groups, edges }: View, { now, joins, moving = [] }: Whereabouts) {
  const travels = edges.filter(({ id }) => moving.includes(id)).flatMap(({ from, to }) => [from, to])
  const said = new Set([...now, ...joins.map(({ id }) => id), ...travels])
  return new Set(groups.map(({ id }) => id).filter((id) => {
    const own = [id, ...groups.filter((group) => group.region && group.parent === id).map((group) => group.id)]
    const within = [...partsWithin(groups, id), ...groups.map((g) => g.id).filter((g) => groupsAround(groups, g).includes(id))]
    return now.includes(id) && !within.some((inner) => said.has(inner)) &&
      !nodes.some(({ mark, group }) => mark === 'start' && group && own.includes(group))
  }))
}

/**
 * Finds where to draw the mark at one end of a link, so it is on what it touches and not on the blue under it.
 * It is null where a link starts and needs no dot: at a mark, or out from under that blue.
 */
export function seats(view: View, boxes: Map<string, Box>, now: string[], { print }: DrawnLook) {
  const reach = print.reach(slip)
  const marks = new Set(view.nodes.filter(({ mark }) => mark && mark !== 'join').map(({ id }) => id))
  return (id: string, at: Point, starts: boolean): Point | null => {
    if (starts && marks.has(id)) return null
    const box = !marks.has(id) && now.includes(id) && boxes.get(id)
    if (!box || !reach) return at
    const right = at.x === box.x + box.w
    if (!right && at.y !== box.y + box.h) return at
    if (starts) return null
    return right ? { x: at.x + reach, y: at.y } : { x: at.x, y: at.y + reach }
  }
}

/** The line under a step's caption, as HTML. It is empty between two states. */
export function nowLine(view: View, frame: Frame): string {
  const words = nowWords(view, whereabouts(view, frame))
  return words && `<div>${escape(words)}</div>`
}
