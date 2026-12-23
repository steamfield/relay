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
  shape: 'round' | 'square' | 'diamond' | 'cylinder' | 'stacked' | 'note'
  group: string | null
  kind: 'service' | 'gateway' | 'client' | 'worker' | 'queue' | 'external' | 'host'
  subtitle: string
  rows: string[]
  outside: boolean
  inside: number
  status: boolean
  owners: string[]
  details: string[]
}
/** What a link draws where it meets a part. `open` is for messages in sequence diagrams. */
export type End = 'none' | 'arrow' | 'open' | 'circle' | 'cross'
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
export interface View {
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
export interface Geometry {
  width: number
  height: number
  solves: number
  boxes: Box[]
  routes: Route[]
  groups: (Rect & { headingX: number; headingY: number; headingWidth: number })[]
}
export interface Diagram extends View {
  version: 1
  metrics: 'system-1'
  /** The colors to draw with. Relay's own when it's left out. */
  palette?: Palette
  layouts: { wide: Geometry; compact: Geometry }
  focus: { nodes: string[]; routes: string[]; steps: string[] }[]
  transcript: { id: string; caption: string; events: string[]; outcome: string }[]
}
