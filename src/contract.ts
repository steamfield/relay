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
export type DiagramType = 'flowchart' | 'sequence' | 'state' | 'er' | 'class' | 'gantt' | 'picture'
/** The types Mermaid draws, by its own names for them. */
export type PictureKind = 'pie' | 'xychart' | 'mindmap' | 'timeline' | 'gitGraph'
/** What a reader sees on a part that opens one. */
export type PictureName = 'Pie chart' | 'Chart' | 'Mindmap' | 'Timeline' | 'Git graph'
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
 * states, an ER diagram its tables, a class diagram its classes and a Gantt chart its tasks. A picture counts as one.
 */
export interface Inside {
  type: DiagramType
  count: number
  /** There exactly when `type` is 'picture', and shown instead of the count. */
  name?: PictureName
}
const nouns: Partial<Record<DiagramType, string>> = {
  sequence: 'message',
  state: 'state',
  er: 'table',
  class: 'class',
  gantt: 'task',
}
/**
 * Says what opens: "3 inside", "6 messages", "8 states", "4 tables", "6 classes", "9 tasks" or "Pie chart".
 * Measuring, drawing and the text version all use it.
 */
export function insideText({ type, count, name }: Inside) {
  const noun = nouns[type]
  return name ?? count + ' ' + (noun ? noun + (count === 1 ? '' : type === 'class' ? 'es' : 's') : 'inside')
}
/** Tells whether two parts open the same thing, or both nothing. */
export const sameInside = (a: Inside | null | undefined, b: Inside | null | undefined) =>
  a?.type === b?.type && a?.count === b?.count && a?.name === b?.name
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
/** `2027-01-11`, or `2027-01-11T09:30:00.000` in a plan with times. Compared as text, the first is earlier. */
export type Day = string
/** What a task changes, in the words a reader sees. */
export interface Changes {
  /** The path of the view that opens. */
  view: string
  /** The parts with a tag in that view, in the order written, each once. Empty when the author named the diagram itself. */
  parts: { id: string; name: string }[]
  /** The title of that view, when it isn't the outermost one or when there are no parts. */
  place?: string
  /** Each path as written, with its name. A tag also goes on these when a reader opens further in. */
  paths: { path: string; name: string }[]
}
/** One bar or diamond of a Gantt chart. */
export interface Task {
  id: string
  from: Day
  /** The moment it's over, without the days off it ends with. Equal to `from` on a milestone, or on a task of no length in a plan with times. */
  to: Day
  status?: 'done' | 'active'
  critical?: true
  milestone?: true
  changes?: Changes
}
/** What a Gantt chart adds to a view. Tasks are its nodes, sections its groups, and `after` its edges. */
export interface Plan {
  /** Left out when tasks last whole days. */
  times?: true
  /** The format has no year, or no date at all. What it doesn't have is never said. */
  without?: 'year' | 'date'
  /** One for each node, in the same order. */
  tasks: Task[]
  /** From `vert`. */
  markers?: { label: string; at: Day }[]
  /**
   * Days off, joined when they touch. `to` is the day after the last. They cover every week and month the tasks
   * are in, because a drawing starts and ends with a whole one.
   */
  off?: { from: Day; to: Day }[]
  /** Left out unless the author turned today's line off. */
  today?: false
  /** The day a week starts on, where 0 is Sunday. Left out for Monday. */
  week?: number
}
/** How a task leads to what it changes. */
export interface TaskLink {
  /** The ID of the task, which is only unique inside its own plan. */
  task: string
  /** The path of the view that opens. */
  to: string
  /** Where on the page that is. Left out when it can't be reached. */
  figureId?: string
}
/** One task that will change a view, or a part of it. */
export interface Planned {
  task: string
  name: string
  /** As a reader sees it: "11 to 22 January". */
  when: string
  status?: 'active'
  /** The names of the parts it changes that have no diagram of their own to say it in. */
  parts?: string[]
  /** The plan's title. Left out when its author gave none. */
  title?: string
  /** The path of the plan's view. Task IDs repeat between plans, so this says whose it is. */
  plan: string
  /** The plan's figure. Left out when it can't be reached. */
  figureId?: string
}
/** What the figure of one view takes from other diagrams in the document. */
export interface ViewTies {
  links?: TaskLink[]
  planned?: Planned[]
}
/** What a page's script reads about a plan. A plan never plays, so its page has no scene. */
export interface PlanData {
  version: 1
  /** The path of the plan's own view. */
  path: string
  /** Empty when the author gave none. */
  title: string
  /**
   * Where today's line can go. `wide` and `compact` are the left and right edge of the strips in each drawing.
   * Left out when there is no line to draw: turned off, or a format without a year.
   */
  today?: { first: Day; last: Day; wide: [number, number]; compact: [number, number] }
  /** Every task that names what it changes, whether or not its link works. */
  tasks: {
    id: string
    name: string
    when: string
    view: string
    parts: { id: string; name: string }[]
    place?: string
    paths: string[]
  }[]
}
/** How Relay uses a color an author gave a picture, which decides what happens when it's hard to read. */
export type ColorUse =
  /** A ground with text of its own. It stays, and the text changes. */
  | 'area'
  /** One of several grounds under the same text, so it moves until that text reads. */
  | 'ground'
  | 'text'
  | 'line'
/** A color an author gave a picture. A marked drawing names it by its place in `Picture.own`. */
export interface OwnColor {
  /** Mermaid's name for the variable. */
  name: string
  color: string
  use: ColorUse
  /** Only on `text`. The role it's drawn on, such as `paper` or `own2`. */
  on?: string
  range: Span
}
/** One value of a series, where Mermaid plots it. */
export interface PlottedPoint {
  /** A name along the axis, or a number as Mermaid writes it. */
  x: string
  /** Left out when the source has no value here. */
  y?: number
  /** The author's own words beside the point. */
  label?: string
}
/** One bar series or line of an XY chart. `name` is empty when it has none. */
export interface PictureSeries {
  type: 'bar' | 'line'
  name: string
  points: PlottedPoint[]
}
/** One commit of a Git graph. Mermaid makes up an ID and a message for some, and those are never in here. */
export interface PictureCommit {
  /** As the author wrote it. It labels the commit. */
  id?: string
  /** As the author wrote it. It labels a commit without an ID. */
  message?: string
  branch: string
  tags: string[]
  /** The branch a merge brings in. */
  merges?: string
  /** What a cherry-pick copies: that commit's label, or "Commit 3". */
  copies?: string
  /**
   * The places of the commits it follows, from 0: its own branch's first, then the one a merge brings in or a copy
   * comes from. Left out when it only follows the commit just before it in the list, and for the first one. Empty
   * for a later commit that follows none.
   */
  parents?: number[]
  /** Its type is HIGHLIGHT. */
  highlighted?: true
  /** Its type is REVERSE, which Mermaid draws with a cross. */
  reversed?: true
}
/** What a picture says, for its version in words. All text is plain. */
export type PictureData =
  /** `showsValues` is there when its author wrote `showData`. */
  | { kind: 'pie'; showsValues?: true; slices: { name: string; value: number }[] }
  | {
      kind: 'xychart'
      /** The bars lie on their side, by its header or its settings. */
      isLying?: true
      /**
       * `names` are the categories. An axis of numbers has a `range` instead, from its left end to its right one. An
       * axis its author left out has neither.
       */
      x: { title: string; names?: string[]; range?: [number, number] }
      /**
       * `range` is the author's, from the bottom to the top, made longer where a value is outside it. It falls only
       * in a chart without bars.
       */
      y: { title: string; range?: [number, number] }
      series: PictureSeries[]
    }
  | { kind: 'mindmap'; topics: { name: string; depth: number }[] }
  /** `runsDown` is there when its author wrote `TD`. */
  | { kind: 'timeline'; runsDown?: true; sections: { name: string; periods: { name: string; events: string[] }[] }[] }
  /** `branches` are in the order they are drawn, with those that have no commit of their own. */
  | { kind: 'gitGraph'; direction?: 'TB' | 'BT'; branches: string[]; commits: PictureCommit[] }
/** What a chart or another type Mermaid draws adds to a view. The view's only part is called `picture`. */
export interface Picture {
  /** The same as `data.kind`. */
  kind: PictureKind
  /** The chart's own title, when the view is inside a part and has the part's name. */
  title?: string
  /**
   * What Mermaid draws: only statements. Titles, settings and commands are blanked, and a reader can change a label or
   * add a last line, such as the range of an axis.
   */
  source: string
  /** The author's options that Relay passes on, by the names in `picture/kinds.ts`. */
  options: Record<string, string | number | boolean>
  /** In the order of the variables in `picture/kinds.ts`. */
  own: OwnColor[]
  data: PictureData
}
/** A picture as Mermaid drew it, with roles for colors, and the size it's shown at. */
export interface PictureGeometry {
  /** A marked drawing, in the one form `parseMarked` reads. */
  svg: string
  width: number
  height: number
}
export interface View {
  /** Left out for a flowchart. */
  type?: Exclude<DiagramType, 'flowchart'>
  /** There exactly when `type` is 'sequence'. */
  sequence?: Sequence
  /** There exactly when `type` is 'gantt'. */
  plan?: Plan
  /** There exactly when `type` is 'picture'. */
  picture?: Picture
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
/** Where one task is drawn. */
export interface PlanRow {
  id: string
  name: Point & { lines: string[] }
  subtitle?: Point & { text: string }
  when: Point & { lines: string[]; anchor: 'start' | 'end' }
  changes?: Point & { lines: string[] }
  strip: Omit<Rect, 'id'>
  /** For a milestone, the square around its diamond. */
  bar: Omit<Rect, 'id'>
  /** The top left of the check, 12 by 12. */
  check?: Point
}
/** A piece of the phone's drawing. `group` is null for tasks before the first section, which are always in sight. */
export interface PlanSection {
  group: string | null
  top: number
  bottom: number
  open: boolean
  /**
   * What stands under the heading when it's closed, placed as if the tasks weren't there. `height` starts under
   * the heading. `when` says "5 tasks, all done, 4 January to 22 February".
   */
  closed: {
    height: number
    when: Point & { lines: string[] }
    strip: Omit<Rect, 'id'>
    bar: Omit<Rect, 'id'>
    check?: Point
    status?: 'done' | 'active'
  }
}
/** Where the parts of a Gantt chart that no other type has go. */
export interface PlanGeometry {
  /**
   * The left and right edge of every strip. Days are spread evenly between them, from `first` to `last`, which
   * are the same at both widths.
   */
  left: number
  right: number
  first: Day
  /** The day after the last one drawn. */
  last: Day
  /** The left end of each date along the top. The two rows are baselines, and the second is under a long plan. */
  dates: { x: number; label: string }[]
  datesY: number
  datesBelowY?: number
  /** The baseline of today's name. Left out only when the plan has no line for today. */
  todayY?: number
  markers: { x: number; label: Point & { text: string; anchor: 'start' | 'end' } }[]
  /** Horizontal, inside every strip. Empty under 4 px a day. */
  off: { x: number; w: number }[]
  /** One for each task, in order. */
  rows: PlanRow[]
  /** On a phone, past 12 tasks. In order from top to bottom, with no gap between them. */
  sections?: PlanSection[]
}
export interface Geometry {
  /** There exactly when the view is a sequence. */
  sequence?: SequenceGeometry
  /** There exactly when the view is a Gantt chart. No link is drawn then, so `routes` is empty. */
  plan?: PlanGeometry
  /** There exactly when the view is a picture. `boxes` has its one part, as large as the drawing. */
  picture?: PictureGeometry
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
