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
export type DiagramType = 'flowchart' | 'sequence' | 'state' | 'er' | 'class'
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
  /** Sequences only. The keys of the state labels that take effect when this phase arrives, in the order written. */
  states?: string[]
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
  /** The steps were made from the messages, so none of them has a name to put on a button. */
  automatic?: true
  /**
   * Sequences only. Nobody chose a `%%@poster`, so before Play the drawing shows every message and branch, and
   * no moment. `poster` is then the end of the first step, and nothing shows it.
   */
  whole?: true
  total: number
  poster: number
  steps: Step[]
}
/** One color for each mode, as six-digit hex. */
export interface Shade {
  light: string
  dark: string
}
/** An author's colors as they are drawn and published. Each is left out when the author set none. */
export interface Paint {
  fill?: Shade
  line?: Shade
  text?: Shade
}
/** A color as an author wrote it, alpha included. `origin` is the class or statement it came from. */
export interface WrittenColor {
  color: string
  range: Span
  origin: string
}
/** What an author asked for on one part, group or link. A class nobody defined can name a team's swatch. */
export interface Authored {
  fill?: WrittenColor
  line?: WrittenColor
  text?: WrittenColor
  swatch?: { name: string; range: Span }
}
/** An author's colors before a host's own colors are known. They stay in memory and are never published. */
export interface Styles {
  parts: Map<string, Authored>
  groups: Map<string, Authored>
  /** By the link's ID. */
  links: Map<string, Authored>
  /** The colors behind a `rect` of a sequence, by the key of its ground. */
  grounds: Map<string, Authored>
  legend: { label: string; color: Authored }[]
}
/**
 * What a part or a group opens. A flowchart counts its own parts, a sequence its messages, a state diagram its
 * states, an ER diagram its tables and a class diagram its classes.
 */
export interface Inside {
  type: DiagramType
  count: number
}
/** Says what opens: "3 inside", "6 messages", "8 states", "4 tables" or "6 classes". Measuring, drawing and the text version all use it. */
export function insideText({ type, count }: Inside) {
  if (type === 'sequence') return count + (count === 1 ? ' message' : ' messages')
  if (type === 'state') return count + (count === 1 ? ' state' : ' states')
  if (type === 'er') return count + (count === 1 ? ' table' : ' tables')
  if (type === 'class') return count + (count === 1 ? ' class' : ' classes')
  return count + ' inside'
}
/** Tells whether two parts open the same thing, or both nothing. */
export const sameInside = (a: Inside | null, b: Inside | null) => a?.type === b?.type && a?.count === b?.count
/** A small fixed drawing in a state diagram, which isn't a state. */
export type Mark = 'start' | 'end' | 'choice' | 'fork' | 'join'
/** What a table or a class lists under its name. */
export interface Section {
  kind: 'fields' | 'methods'
  rows: Row[]
}
/** One field, or one method of a class. */
export interface Row {
  name: string
  type?: string
  /** In this order. */
  keys?: ('primary' | 'foreign' | 'unique')[]
  visibility?: 'public' | 'private' | 'protected' | 'package'
  static?: true
  abstract?: true
  /** Only in the text version. */
  comment?: string
}
export interface Part {
  id: string
  /** State diagrams. `label` is then its name for screen readers, and is never drawn. */
  mark?: Mark
  /** On a note, the state or composite state it belongs to. No link says so. */
  attached?: string
  /** What a table or a class lists under its name. Left out when it lists nothing. */
  sections?: Section[]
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
  /** The part this view opens, drawn as itself. Never with `outside`, and it opens nothing. */
  self?: true
  /** Null when nothing opens. */
  inside: Inside | null
  status: boolean
  owners: string[]
  /** Every reason a state gives, so a name has room for the longest. Empty in a sequence, whose lines have them. */
  details: string[]
  paint?: Paint
  /** An http, https, mailto or relative address that the name links to. */
  href?: string
}
/** The ends of links in ER and class diagrams: four crow's feet, then the marks of a class's relations. */
export type RelationEnd = 'one' | 'maybe' | 'any' | 'some' | 'triangle' | 'diamond' | 'hollow-diamond'
/** The ends every page can draw. `open` and the two halves are for messages in sequence diagrams. */
export type LinkEnd = 'none' | 'arrow' | 'open' | 'circle' | 'cross' | 'half-top' | 'half-bottom'
/** What a link draws where it meets a part. */
export type End = LinkEnd | RelationEnd
export interface Edge {
  /** Unique in its view. `from>to` unless the author named the link or there are several. */
  id: string
  /** A part or a group. They share one set of IDs. */
  from: string
  to: string
  /** A break in the text is a `\n`. */
  label: string
  /** Left out for the usual ends: nothing at `from`, an arrow at `to`. */
  ends?: { from: End; to: End }
  /** ER and class diagrams. The words at each end, already plain: "any number". */
  endWords?: { from?: string; to?: string }
  /** Class diagrams. Relay wrote the label, which reads toward the mark. Left out when the author wrote one. */
  relation?: true
  style: 'solid' | 'dotted'
  weight: 'normal' | 'thick'
  heavy: boolean
  paint?: Paint
  /** How many rows a longer link leaves. Layout reads it, and it's never published. */
  length?: 2 | 3
}
/** The ends of a link, with the usual ones filled in. */
export function endsOf({ ends }: Pick<Edge, 'ends'>): { from: End; to: End } {
  return ends ?? { from: 'none', to: 'arrow' }
}
/** Who sends a message and who gets it. An arrow with its only end at the start, `A/|-B`, comes from B. */
export function direction({ from, to, ends }: Pick<Edge, 'from' | 'to' | 'ends'>) {
  const written = endsOf({ ends })
  return written.from !== 'none' && written.to === 'none' ? { from: to, to: from } : { from, to }
}
/** A name for a place with room for one line. */
export function oneLine(text: string) {
  return text.replaceAll('\n', ' ')
}
export interface Group {
  id: string
  label: string
  /** The parts directly in it. The parts of a group inside it are only in that one. */
  nodes: string[]
  /** The group around this one. Left out on the outermost. */
  parent?: string
  /** Its own direction. Left out when it has none, or when a link crosses its edge. */
  direction?: View['direction']
  /** One of several things that go on at once in a composite state. Its `label` is "Together, 1 of 2". */
  region?: { index: number; count: number }
  inside: Inside | null
  paint?: Paint
}
/** Use the same heading for measurement, drawing and the text inventory. */
export function heading(group: Group) {
  return group.inside ? group.label + ' · ' + insideText(group.inside) : group.label
}
export type BlockKind = 'alt' | 'opt' | 'loop' | 'par' | 'critical' | 'break'
/**
 * One thing in a sequence, in source order. `key` is unique in the view: an edge ID for a message, else `item-1`, `item-2`.
 * Those count in the order things open in the source: a block, its first branch, what is in that branch, the next branch.
 * The labels that `%%@state` writes are numbered after all of them.
 */
export type SequenceItem =
  | { type: 'message'; key: string; number?: string; central?: 'from' | 'to' | 'both' }
  | { type: 'note'; key: string; parts: string[]; side: 'left' | 'right' | 'over'; text: string }
  | { type: 'busy'; key: string; part: string; on: boolean }
  | { type: 'create' | 'end'; key: string; part: string }
  | { type: 'state'; key: string; part: string; state: State; detail: string }
  | { type: 'ground'; key: string; items: SequenceItem[]; color?: Shade }
  | { type: 'block'; key: string; kind: BlockKind; branches: Branch[] }
/** One path through a block. */
export interface Branch {
  key: string
  text: string
  /** Whether the story plays it. Left out when there is no story. */
  taken?: boolean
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
  /** What the author's colors mean, in the order written. */
  legend?: { label: string; paint: Paint }[]
  /** Places that `~~~` keeps two parts apart. Layout reads them, and they are never published. */
  spacers?: { from: string; to: string; length: 1 | 2 | 3 }[]
  /** The author gave no direction, so the drawing goes the way that fits. Layout reads it, and it's never published. */
  anyDirection?: true
  /** The author's colors as written. They are never published. */
  styles?: Styles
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
/** Where a row is drawn. Baselines are from the top of the part. */
export interface PlacedRow {
  y: number
  lines: string[]
  /** There when the type took a line of its own, under the name. */
  typeY?: number
  type?: string[]
}
export interface Box extends Content, Point {
  content?: Content
  /**
   * One for each of the part's sections, with a place for each row that is drawn. `more` is how many aren't, and
   * the baseline of the words that say so.
   */
  sections?: { plate?: { y: number; h: number }; rows: PlacedRow[]; more?: { y: number; count: number } }[]
}
/**
 * Words at one end of a link. The point is on their first baseline, at the side that keeps its distance from the
 * link: the left one with `start`, the right one with `end`. A font can be narrower than layout measures, so the
 * middle would leave a gap.
 */
export interface EndText extends Point {
  lines: string[]
  anchor: 'start' | 'end'
}
export interface Route {
  key: string
  points: Point[]
  /** Where the text goes: the middle of its first baseline. `lines` is there only when it has several. */
  label: (Point & { lines?: string[] }) | null
  distances: number[]
  /** Where the words at each end go. */
  ends?: { from?: EndText; to?: EndText }
  /** The first-named table is below or to the right, so an arrow beside the text says which way to read it. */
  reads?: 'up' | 'left'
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
  /** What a phone shows during each step, in the order of the steps. Empty on a wide drawing. */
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
  /** `listed` is a box of a sequence whose name is wider than its frame, so the legend has it. */
  groups: (Rect & { headingX: number; headingY: number; headingWidth: number; listed?: true })[]
}
/** What a sequence draws. Null is the whole still. */
export type Moment = {
  step: string
  facts: Facts
  /** The messages of earlier steps. */
  past: string[]
  /** The messages of this step that have left, whether or not they have arrived. */
  current: string[]
  /** The state labels that have taken effect, in that order. A participant is in the state of its last one. */
  states: string[]
} | null
export interface Diagram extends View {
  version: 1
  metrics: 'system-1'
  /** The colors to draw with. Relay's own when it's left out. */
  palette?: Palette
  layouts: { wide: Geometry; compact: Geometry }
  focus: { nodes: string[]; routes: string[]; steps: string[] }[]
  transcript: { id: string; caption: string; events: string[]; outcome: string }[]
}
