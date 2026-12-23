/** Gives every link beside a phone's column its lane, with the outlines of the groups around them. */
import { endsOf, type Box, type Group, type Point } from '../contract.js'
import { reach as markReach } from '../outline.js'
import { wordInset } from './end-words.js'
import { LayoutError } from './error.js'
import { countAreas } from './join-words.js'
import { headingWidth, type GroupStyle } from './nesting.js'
import type { Area, MeasuredView } from './own-group.js'
import { regionStyle } from './regions.js'
import {
  corner, isDot, margin, middleOf, portPitch, textClear, textGap, textLift, textOf, type Beside, type End,
  type Lane, type Placed, type Row,
} from './strip-rows.js'

/** Between two lanes, and from a lane to what it passes. */
export const lanePitch = 8

/** Something a lane has to pass on its right. */
interface Obstacle {
  top: number
  bottom: number
  right: number
}

const overlaps = (a: Pick<Obstacle, 'top' | 'bottom'>, b: Pick<Obstacle, 'top' | 'bottom'>, gap: number) =>
  a.top < b.bottom + gap && b.top < a.bottom + gap

/** The bends of a choice's links between its slope and their own height, the outermost nearest to the choice. */
function fanOf(box: Box, ends: End[]) {
  const middle = middleOf(ends)
  const slope = Math.min(portPitch / 2, 13 / Math.max(1, ends.length - 1 - middle))
  const steps = ends.map((_, i) => (i === middle ? -1 : i < middle ? i : ends.length - 1 - i))
  const bends = steps.map((step) => (step < 0 ? 0 : box.x + box.w + portPitch + lanePitch * step))
  return { exits: ends.map((_, i) => box.y + box.h / 2 + slope * (i - middle)), bends }
}

/** Where a row's ends and their text are. */
function endAreas(row: Row, top: number, right: number) {
  const { box, ends, item } = row
  const isChoice = item.type === 'part' && item.node.mark === 'choice'
  const fan = isChoice && box ? fanOf({ ...box, x: right - box.w, y: top }, ends) : undefined
  const textX = Math.max(right + textGap, ...(fan?.bends ?? []).map((bend) => bend && bend + lanePitch))
  return { fan, textX, reach: Math.max(right, ...(fan?.bends ?? [])) }
}

/** The group that the outline of a place belongs to, or nothing for a part. */
const groupAt = ({ item }: Row): Group | undefined => (item.type === 'part' ? undefined : item.group)

/** Where everything is from left to right, once every lane has its place. */
interface Spread {
  counts: Map<string, Area>
  groups: Map<string, Area & { id: string }>
  /** Where the text of each lane starts. */
  texts: Map<Lane, number>
}

/** What the lanes are placed around. */
interface Around {
  view: MeasuredView
  placed: Placed
  lanes: Lane[]
  besides: Beside[]
  column: Area
  /** Where links run down through the column. */
  middle: number
  style: GroupStyle
  /** Tells whether a link runs down through the top of a group, where its heading would start. */
  isEntered(group: Group): boolean
}

/**
 * Gives every lane its place, the shortest nearest to the parts, and the ones inside a group before those that
 * pass it.
 */
export function spreadLanes({ view, placed, lanes, besides, column, middle, style, isEntered }: Around): Spread {
  const { rows, tops, boxes, extents } = placed
  const spread: Spread = { counts: countAreas(view, boxes.values()), groups: new Map(), texts: new Map() }
  /** `of` is the part or place it belongs to. */
  const obstacles: (Obstacle & { of?: string | number })[] = []
  const done: Lane[] = []
  const besideOf = (lane: Lane) => besides.find(({ leaves }) => leaves === lane.edge)
  const halfText = (lane: Lane) => (lane.textAt === 'lane' ? textOf(lane.edge)!.w / 2 + textClear : 0)
  /** How far down the drawing a lane goes. */
  function rangeOf(lane: Lane) {
    const ys = [...new Set([lane.start, lane.end])].flatMap((place) =>
      rows[place].ends.filter((end) => end.lane === lane).map(({ offset }) => tops[place] + offset))
    const beside = besideOf(lane)
    if (beside) {
      const { y, h } = boxes.get(beside.state.id)!
      ys.push(lane.forward ? y + h : y)
    }
    return { top: Math.min(...ys), bottom: Math.max(...ys) }
  }
  /** Notes what a row, its links and their text take up. */
  function addRow(place: number, right: number) {
    const { box, ends, notes = [] } = rows[place]
    const { textX, reach } = endAreas(rows[place], tops[place], right)
    const of = place
    if (box) obstacles.push({ of, top: tops[place], bottom: tops[place] + box.h, right: reach })
    const count = box && spread.counts.get(box.id)
    if (count) obstacles.push({ top: count.y, bottom: count.y + count.h, right: count.x + count.w })
    if (box) for (const { x, y, w, h } of notes)
      obstacles.push({ top: tops[place] + y, bottom: tops[place] + y + h, right: x + w })
    for (const { lane, text, offset, room } of ends) {
      const line = tops[place] + offset
      obstacles.push({ of, top: line, bottom: line, right: reach + (lane.own ? portPitch : 0) })
      if (room) obstacles.push({ top: line - room.above, bottom: line + room.below, right: right + room.w - lanePitch })
      if (!text || room) continue
      spread.texts.set(lane, textX)
      const top = line - textLift - portPitch - text.rise
      obstacles.push({ top, bottom: line - textLift + 4, right: textX + text.w })
    }
  }
  function placeLane(lane: Lane) {
    const range = rangeOf(lane)
    const beside = besideOf(lane)
    const passed = obstacles
      .filter((other) => overlaps(range, other, textClear) && (!beside || other.of !== beside.state.id))
      .map(({ of, right }) => right + ([lane.start, lane.end].includes(of as number) ? portPitch : lanePitch))
    const others = done
      .filter((other) => overlaps(range, rangeOf(other), lanePitch))
      .map((other) => other.x + halfText(other) + lanePitch)
    const text = spread.texts.get(lane)
    const pastText = text === undefined ? 0 : text + textOf(lane.edge)!.w + lanePitch
    lane.x = Math.ceil(Math.max(pastText, ...passed, ...others) + halfText(lane))
    done.push(lane)
    if (!beside) return
    const { x, w } = boxes.get(beside.state.id)!
    lane.x = Math.max(lane.x, x + corner)
    if (lane.x > x + w - corner)
      throw new LayoutError(`The link ${lane.edge.id} misses the state it leaves.`, 'Reduce the number of links.', {
        link: lane.edge.id,
      })
  }
  const levelsIn = (id: string): number =>
    1 + Math.max(0, ...view.groups.filter(({ parent }) => parent === id).map((group) => levelsIn(group.id)))
  const leftOf = (group: Group) => {
    const levels = group.region ? levelsIn(group.parent!) - 1 : levelsIn(group.id)
    return column.x - margin * levels
  }
  /** How far right a group has to reach for the words and marks inside its outline, past what is on their link. */
  function pastWords(group: Group): number[] {
    return rows.flatMap(({ ends }, place) => ends.flatMap(({ lane: { edge, own }, offset, room }) => {
      if (own !== group.id || !room) return []
      const side = edge.from === own ? 'from' : 'to'
      const taken = Math.max((edge.words?.[side]?.w ?? 0) + wordInset, markReach[endsOf(edge)[side]])
      const line = tops[place] + offset
      const range = { top: line - room.above, bottom: line + room.below }
      const inner = [...spread.groups.values()].map(({ x, y, w, h }) => ({ top: y, bottom: y + h, right: x + w }))
      const passed = [...done.map((lane) => ({ ...rangeOf(lane), right: lane.x })), ...inner]
        .filter((other) => overlaps(range, other, 0))
      return passed.map(({ right }) => right + lanePitch + taken)
    }))
  }
  function rightOf(group: Group) {
    const { top, bottom } = extents.get(group.id)!
    const isInside = (area: { top: number; bottom: number }) => area.top >= top && area.bottom <= bottom
    const heading = isEntered(group) ? middle + textGap : leftOf(group) + style.headingX
    return Math.ceil(Math.max(
      column.x + column.w + margin * levelsIn(group.id),
      heading + headingWidth(group, regionStyle(group, style)) + textGap,
      ...obstacles.filter(isInside).map((area) => area.right + margin),
      ...done.filter((lane) => isInside(rangeOf(lane))).map((lane) => lane.x + halfText(lane) + margin),
      ...pastWords(group),
    ))
  }
  function outline(group: Group, right: number) {
    const { top, bottom } = extents.get(group.id)!
    const x = leftOf(group)
    spread.groups.set(group.id, { id: group.id, x, y: top, w: right - x, h: bottom - top })
    obstacles.push({ top, bottom, right })
    for (const [place, row] of rows.entries()) if (groupAt(row) === group) addRow(place, right)
  }
  const inward = lanes.filter(({ own }) => !own).toSorted((a, b) => a.end - a.start - (b.end - b.start))
  /** Places what is in one group, or outside all of them, after the groups in there. Regions are equally wide. */
  function settle(scope: Group | undefined) {
    const inner = view.groups.filter(({ parent }) => parent === scope?.id)
    for (const group of inner) {
      settle(group)
      if (!group.region) outline(group, rightOf(group))
    }
    const regions = inner.filter(({ region }) => region)
    const right = Math.max(...regions.map(rightOf))
    for (const region of regions) outline(region, right)
    for (const [place, { item, box }] of rows.entries())
      if (item.type === 'part' && (item.node.group ?? undefined) === scope?.id) {
        const { x, w } = boxes.get(box!.id)!
        addRow(place, x + w)
      }
    for (const { state } of besides) {
      const { x, y, w, h } = boxes.get(state.id)!
      if ((state.group ?? undefined) === scope?.id) obstacles.push({ of: state.id, top: y, bottom: y + h, right: x + w })
    }
    for (const lane of inward) if (lane.scope === scope?.id) placeLane(lane)
  }
  settle(undefined)
  return spread
}

/** Where a lane's end meets its part, from the outline out to the lane. */
export function endPoints({ lane, offset, up, exit }: End, row: Row, top: number, right: number, middle: number): Point[] {
  const { item, box, ends } = row
  const y = top + offset
  if (exit !== undefined) return [{ x: middle + exit, y: up ? top : top + box!.h }, { x: middle + exit, y }]
  if (item.type === 'part' && isDot(item.node) && offset !== box!.h / 2)
    return [{ x: middle, y: offset < 0 ? top : top + box!.h }, { x: middle, y }]
  const { fan } = endAreas(row, top, right)
  const index = ends.findIndex((end) => end.lane === lane && end.up === up)
  if (!fan || !fan.bends[index]) return [{ x: right, y }]
  const [slope, bend] = [fan.exits[index], fan.bends[index]]
  return [{ x: right, y: slope }, { x: bend, y: slope }, { x: bend, y }]
}
