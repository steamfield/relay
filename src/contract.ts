import type { Palette } from './render/ink.js'

/** Coordinates are UTF-16 offsets in the original source. Lines and columns start at one. */
export interface Span {
  start: number
  end: number
  line: number
  column: number
  endColumn?: number
}
export interface Diagnostic {
  code: string
  message: string
  repair: string
  actual?: string
  expected?: string[]
  severity: 'error' | 'warning'
  range?: Span
  related?: Span
  cause?: unknown
  location?: string
  path?: string
  pathRange?: Span
}
export type Result<T> = { ok: true; value: T } | { ok: false; diagnostics: Diagnostic[] }
export function success<T>(value: T): Result<T> {
  return { ok: true, value }
}
export function failure(
  code: string,
  message: string,
  repair: string,
  extra: Partial<Diagnostic> = {},
): Result<never> {
  return { ok: false, diagnostics: [{ code, message, repair, severity: 'error', ...extra }] }
}
/** Freeze JSON values without exposing mutable cached checkpoints. */
export function freeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const member of Object.values(value)) freeze(member)
    Object.freeze(value)
  }
  return value
}
/** A flowchart is the default and is never written on the wire. */
export type DiagramType = 'flowchart' | 'sequence'
export type State = 'idle' | 'running' | 'waiting' | 'done' | 'failed'
export interface Fact {
  state: State
  detail: string
  owner: string | null
}
export type Facts = Record<string, Fact>
export type Write = [string, 'state', State, string] | [string, 'owner', string | null]
export interface Transfer {
  from: string
  to: string
  key: string
  reverse: boolean
  label: string
  tone: '' | 'blocked' | 'attention'
  length: 1
}
export interface Phase {
  depart: number
  arrive: number
  transfers: Transfer[]
  writes: Write[]
}
export interface Step {
  id: string
  caption: string
  start: number
  settleAt: number
  end: number
  checkpoint: Facts
  timed: Phase[]
}
export interface Story {
  total: number
  poster: number
  steps: Step[]
}
export interface Part {
  id: string
  /** A break in the name is a `\n`. */
  label: string
  shape:
    | 'round'
    | 'square'
    | 'diamond'
    | 'cylinder'
    | 'stacked'
    | 'note'
    | 'pill'
    | 'circle'
    | 'ring'
    | 'hexagon'
    | 'pipe'
    | 'slanted'
    | 'document'
    | 'framed'
  group: string | null
  kind: 'service' | 'gateway' | 'client' | 'worker' | 'queue' | 'external' | 'host' | 'person'
  subtitle: string
  rows: string[]
  outside: boolean
  inside: number
  status: boolean
  owners: string[]
  details: string[]
}
/** What a link draws where it meets a part. `open` and the two halves are for messages in sequence diagrams. */
export type End = 'none' | 'arrow' | 'open' | 'circle' | 'cross' | 'half-top' | 'half-bottom'
export interface Edge {
  /** Unique in its view. `from>to` unless the author named the link or there are several. */
  id: string
  from: string
  to: string
  /** A break in the text is a `\n`. */
  label: string
  /** Left out for the usual ends: nothing at `from`, an arrow at `to`. */
  ends?: { from: End; to: End }
  style: 'solid' | 'dotted'
  weight: 'normal' | 'thick'
  heavy: boolean
}
/** The ends of a link, with the usual ones filled in. */
export function endsOf({ ends }: Pick<Edge, 'ends'>): { from: End; to: End } {
  return ends ?? { from: 'none', to: 'arrow' }
}
/** A name for a place with room for one line. */
export function oneLine(text: string) {
  return text.replaceAll('\n', ' ')
}
export interface Group {
  id: string
  label: string
  nodes: string[]
  inside: number
}
/** Use the same heading for measurement, drawing and the text inventory. */
export function heading(group: Group) {
  return group.inside ? group.label + ' · ' + group.inside + ' inside' : group.label
}
export type BlockKind = 'alt' | 'opt' | 'loop' | 'par' | 'critical' | 'break'
/**
 * One thing in a sequence, in source order. `key` is unique in the view: an edge ID for a message, else `item-1`, `item-2`.
 * Those count in the order things open in the source: a block, its first branch, what is in that branch, the next branch.
 */
export type SequenceItem =
  | { type: 'message'; key: string; number?: string; central?: 'from' | 'to' | 'both' }
  | { type: 'note'; key: string; parts: string[]; side: 'left' | 'right' | 'over'; text: string }
  | { type: 'busy'; key: string; part: string; on: boolean }
  | { type: 'create' | 'end'; key: string; part: string }
  | { type: 'state'; key: string; part: string; state: State; detail: string }
  | { type: 'ground'; key: string; items: SequenceItem[] }
  | { type: 'block'; key: string; kind: BlockKind; branches: Branch[] }
/** One path through a block. */
export interface Branch {
  key: string
  text: string
  items: SequenceItem[]
}
/** What a sequence adds to a view. Participants are the view's nodes, boxes its groups and messages its edges. */
export interface Sequence {
  items: SequenceItem[]
  /** From `link` and `links`, for the text version. */
  links?: { part: string; label: string; href: string }[]
}
export interface View {
  /** Left out for a flowchart. */
  type?: Exclude<DiagramType, 'flowchart'>
  /** There exactly when `type` is 'sequence'. */
  sequence?: Sequence
  /** For screen readers, from `accTitle` and `accDescr`. */
  accessible?: { title?: string; description?: string }
  path: string
  title: string
  summary: string
  direction: 'LR' | 'RL' | 'TB' | 'BT'
  groups: Group[]
  edges: Edge[]
  nodes: Part[]
  story: Story | null
}
export interface Point {
  x: number
  y: number
}
export interface Rect extends Point {
  id: string
  w: number
  h: number
}
export interface Content {
  id: string
  w: number
  h: number
  titleY: number
  lines: string[]
  subtitle: string[]
  detailY: number
  details: { text: string; lines: string[] }[]
  rows: { id: string; y: number; h: number; lines: string[] }[]
  ownerLines?: { id: string | null; lines: string[] }[]
  ownerY?: number
}
export interface Box extends Content, Point {
  content?: Content
}
export interface Route {
  key: string
  points: Point[]
  /** Where the text goes: the middle of its first baseline. `lines` is there only when it has several. */
  label: (Point & { lines?: string[] }) | null
  distances: number[]
  messages?: (Point & { step: string; lines: string[]; width: number })[]
}
/** Where the parts of a sequence that a flowchart doesn't have go. */
export interface SequenceGeometry {
  /**
   * One per participant, from the lower edge of its name. A part created on a phone hangs 9 px under its
   * message, and its line starts at that message. `ended` draws a cross at `bottom`, with the words from there.
   */
  lines: { part: string; x: number; top: number; bottom: number; ended?: Point & { lines: string[] } }[]
  /** Top of the repeated names. They are decoration and never a target. */
  repeat?: number
  /** How names sit on a phone, where they are drawn small. Left out on a wide drawing. */
  names?: 'row' | 'staggered' | 'scroll'
  /** The far end of a message in words, where a drawing scrolls. It starts at `x`, under the message's line. */
  far?: (Point & { key: string; lines: string[] })[]
  /** `id` is a branch's key. `level` starts at 0. */
  frames: (Rect & { level: number; heading: Point & { lines: string[] } })[]
  grounds: Rect[]
  notes: (Rect & { lines: string[] })[]
  bars: Rect[]
  /** `id` is the state item's key. */
  states: (Rect & { lines: string[] })[]
  /** What a phone shows during each step. */
  rows: { step: string; top: number; bottom: number }[]
}
export interface Geometry {
  /** There exactly when the view is a sequence. */
  sequence?: SequenceGeometry
  width: number
  height: number
  solves: number
  boxes: Box[]
  routes: Route[]
  groups: (Rect & { headingX: number; headingY: number; headingWidth: number })[]
}
/** What a sequence draws. Null is the whole still. */
export type Moment = { step: string; facts: Facts } | null
export interface Diagram extends View {
  version: 1
  metrics: 'system-1'
  /** The colors to draw with. Relay's own when it's left out. */
  palette?: Palette
  layouts: { wide: Geometry; compact: Geometry }
  focus: { nodes: string[]; routes: string[]; steps: string[] }[]
  transcript: { id: string; caption: string; events: string[]; outcome: string }[]
}
