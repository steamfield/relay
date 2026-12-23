/** Finds room for the notes of states and classes, beside or above what they belong to. */
import type { Box, Part, Point, Rect, View } from '../contract.js'
import { LayoutError } from './error.js'
import { measure, minimumWidth } from './measure.mjs'
import type { Area } from './own-group.js'
import { nameWidth } from './type.mjs'

/** From a state to its note. */
export const noteGap = 24
/** Between two notes on one state. */
const stackGap = 8
/** How wide a note on a wide page can be. The first width that takes few lines is used. */
const noteWidths = [160, 200, 240]
const fewLines = 5
/** From a note in a group to a link beside it. */
export const besideLink = 12
/** From a note in a group to what is under it. */
export const underNote = 16
/** A note in a group needs at least this much between the links that come in above it. */
export const leastNote = 96
/** The engine leaves this much between a part and its label by itself. */
const engineGap = 5

type Notes = Map<string, Part[]>

/** Takes the notes out of a view, and lists them by the state or composite state they belong to. */
export function detach<V extends Pick<View, 'nodes' | 'groups'>>(view: V): { bare: V; notes: Notes } {
  const attached = view.nodes.filter((node) => node.attached !== undefined)
  if (!attached.length) return { bare: view, notes: new Map() }
  const ids = new Set(attached.map(({ id }) => id))
  const bare = {
    ...view,
    nodes: view.nodes.filter(({ id }) => !ids.has(id)),
    groups: view.groups.map((group) => ({ ...group, nodes: group.nodes.filter((id) => !ids.has(id)) })),
  }
  return { bare, notes: Map.groupBy(attached, (note) => note.attached!) }
}

/** The notes of one state on top of each other, the first at the bottom. */
export interface Stack {
  w: number
  h: number
  /** With their places from the top left of the stack. */
  boxes: Box[]
}

/** How wide a stack is when no line of it wraps. */
export const naturalWidth = (notes: Part[]) => Math.max(minimumWidth, ...notes.map((note) => nameWidth(note)))

/** Wraps notes to one width and puts them on top of each other. */
export function stackNotes(notes: Part[], w: number): Stack {
  const boxes: Box[] = []
  let h = 0
  for (const note of notes.toReversed()) {
    const box = measure(note, new Map(), w) as Box
    const y = h && h + stackGap
    boxes.push({ ...box, x: 0, y })
    h = y + box.h
  }
  return { w, h, boxes }
}

/** The notes of a state on a wide page. */
export function wideStack(notes: Part[]): Stack {
  const stacks = noteWidths.map((width) => stackNotes(notes, Math.min(width, naturalWidth(notes))))
  return stacks.find(({ boxes }) => boxes.every(({ lines }) => lines.length <= fewLines)) ?? stacks.at(-1)!
}

/** Moves a stack to its place in the drawing. */
export const stackAt = ({ boxes }: Stack, x: number, y: number): Box[] =>
  boxes.map((box) => ({ ...box, x, y: box.y + y }))

type Direction = View['direction']

/** The notes of a wide page before the engine runs. */
export interface WidePlan {
  notes: Notes
  /** The notes of each state, wrapped. */
  stacks: Map<string, Stack>
  /** How much height to keep under the heading of a composite state. */
  heights: Map<string, number>
}

/** Wraps the notes of every state, and guesses how high those of a composite state get. */
export function planNotes(notes: Notes, groups: View['groups']): WidePlan {
  const isGroup = new Set(groups.map(({ id }) => id))
  const [atGroups, atStates] = [true, false].map((wanted) =>
    [...notes].filter(([id]) => isGroup.has(id) === wanted))
  return {
    notes,
    stacks: new Map(atStates.map(([id, own]) => [id, wideStack(own)])),
    heights: new Map(atGroups.map(([id, own]) => [id, wideStack(own).h])),
  }
}

/**
 * What the engine has to know about a state with notes: they are a label outside it, so links still end on the
 * state's own sides, and nothing else comes where the notes go.
 *
 * @param room - How much higher the engine takes the state to be than it is drawn, when the drawing goes down.
 */
export function noteLabel({ stacks }: WidePlan, id: string, across: boolean, room: number) {
  const stack = stacks.get(id)
  if (!stack) return
  const gap = noteGap - engineGap
  return across
    ? { text: 'note', width: stack.w, height: stack.h + gap }
    : { text: 'note', width: stack.w + gap, height: stack.h + room }
}

/** Which side of a state its notes are on, for the engine. */
export function noteSide(direction: Direction) {
  const side = { LR: 'V_TOP H_LEFT', RL: 'V_TOP H_RIGHT', TB: 'H_RIGHT V_CENTER', BT: 'H_RIGHT V_CENTER' }[direction]
  return { 'elk.nodeLabels.placement': 'OUTSIDE ' + side }
}

/**
 * What the notes of a composite state take under its heading.
 *
 * @param width - How wide they will be. Left out when only the engine can tell.
 */
export function noteRoom({ notes, heights }: WidePlan, id: string, width?: number) {
  if (!heights.has(id)) return { width: 0, height: 0 }
  const height = width === undefined ? heights.get(id)! : stackNotes(notes.get(id)!, width).h
  return { width: leastNote, height: height + underNote }
}

/** Puts the notes of a state or class above it when the drawing goes across, and beside it when it goes down. */
export function placeAtState(stack: Stack, state: Rect, direction: Direction): Box[] {
  if (direction === 'LR') return stackAt(stack, state.x, state.y - noteGap - stack.h)
  if (direction === 'RL') return stackAt(stack, state.x + state.w - stack.w, state.y - noteGap - stack.h)
  return stackAt(stack, state.x + state.w + noteGap, state.y + Math.round((state.h - stack.h) / 2))
}

/** The widest stretch of a band that no link comes near. */
function freeStretch({ x, y, w, h }: Area, links: Area[]): { x: number; w: number } {
  const passing = links
    .filter((link) => link.y < y + h + besideLink && link.y + link.h > y - besideLink)
    .map((link) => ({ from: link.x - besideLink, to: link.x + link.w + besideLink }))
    .sort((a, b) => a.from - b.from)
  let widest = { x, w: 0 }
  let start = x
  for (const { from, to } of [...passing, { from: x + w, to: x + w }]) {
    const end = Math.min(from, x + w)
    if (end - start > widest.w) widest = { x: start, w: end - start }
    start = Math.max(start, to)
  }
  return widest
}

/** What the drawing around the notes looks like. */
interface Surroundings {
  states: Map<string, Rect>
  /** What is free under the heading of each composite state with notes, from side to side. */
  bands: Map<string, Point & { w: number }>
  links: Area[]
  directionAt(id: string): Direction
}

/**
 * Places every note. The notes of a composite state go across its whole width, or beside the links that come in
 * from above.
 *
 * @returns The notes, and how high those of each composite state are. One that got too high is left out.
 * @throws {LayoutError} When links leave no room for a word.
 */
export function placeNotes({ notes, stacks, heights }: WidePlan, { states, bands, links, directionAt }: Surroundings) {
  const boxes = [...stacks].flatMap(([id, stack]) => placeAtState(stack, states.get(id)!, directionAt(id)))
  const needed = new Map<string, number>()
  for (const [id, h] of heights) {
    const band = bands.get(id)!
    const { x, w } = freeStretch({ ...band, h }, links)
    if (w < minimumWidth) throw new LayoutError('Links leave no room for a note.', 'Move the note to a state.')
    const stack = stackNotes(notes.get(id)!, w)
    needed.set(id, stack.h)
    if (stack.h <= h) boxes.push(...stackAt(stack, x, band.y))
  }
  return { boxes, needed }
}

/** From a state on a phone to the note below it. */
const noteDrop = 16

/** The space at a state in a phone's column. */
interface PhoneRoom {
  state: Area
  /** Where notes have to end, clear of the lanes that pass. */
  right: number
  /** Links leave or reach the right of the state. */
  isTaken: boolean
  /** Where a link leaves the bottom of the state. */
  exit?: number
}

/** The notes of a state on a phone: beside it when there is room and no link needs that side, and below it otherwise. */
export function phoneStack(notes: Part[], { state, right, isTaken, exit }: PhoneRoom): Box[] {
  const natural = naturalWidth(notes)
  const beside = state.x + state.w + noteGap
  if (!isTaken && right - beside >= leastNote) {
    const stack = stackNotes(notes, Math.min(natural, right - beside))
    return stackAt(stack, beside, state.y + Math.round((state.h - stack.h) / 2))
  }
  const x = exit === undefined ? state.x : exit + besideLink
  const stack = stackNotes(notes, Math.min(natural, Math.max(leastNote, right - x)))
  // The first note is the nearest to its state here too.
  let y = state.y + state.h + noteDrop
  return stack.boxes.toReversed().map((box) => {
    const placed = { ...box, x, y }
    y += box.h + stackGap
    return placed
  })
}
