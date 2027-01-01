/** Finds a place for the "Changes" tag of each part, and keeps it there. */
import type { Point } from '../contract.js'
import { openerOf, openMap, partIn, shownDrawing } from './gantt-shown.js'
import type { Visit } from './gantt-visit.js'
import { scaleOf } from './scale.js'

/** The edges of something on the page, as `getBoundingClientRect` gives them but in the map's own pixels. */
export type Edges = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** What a tag has to stay clear of. */
export interface Around {
  /** Every word in the drawing, and the tags already placed. */
  words: Edges[]
  /** Every arrowhead. */
  ends: Edges[]
  /** The other parts. A tag reaches over one only when nothing else is free. */
  others: Edges[]
  /** How far a tag can go: the drawing, and 14 px more above it and at its sides. */
  bounds: Edges
}

/** The outside of a tag, as `gantt-tags.css` sets it. */
const size = { w: 82, h: 22 }
/** How far a tag on a corner reaches above the part and past its side. */
const raised = 13
const reach = 14
/** The space between a part and a tag beside it. */
const clear = 3
/** How far apart the places along an edge are. */
const step = 8

/** The class of a map whose tags can reach above it. */
const roomy = 'relay-roomy'

const meet = (a: Edges, b: Edges) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
const within = (a: Edges, b: Edges) =>
  a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom

/** The numbers from one to another, both included. */
function* between(from: number, to: number) {
  const by = Math.sign(to - from) * step
  for (let at = from; (to - at) * by > 0; at += by) yield at
  yield to
}

/** The places for a tag, the best first. */
function* places(part: Edges, { w, h }: typeof size): Generator<Point> {
  const corner = part.top - raised
  const above = part.top - clear - h
  const right = part.right + reach - w
  const left = part.left - reach
  yield { x: right, y: corner }
  yield { x: part.right - w, y: above }
  yield { x: left, y: corner }
  const low = part.bottom + raised - h
  for (const y of [corner, above, low, part.bottom + clear])
    for (const x of between(right, left)) yield { x, y }
  for (const x of [right, left])
    for (const y of between(corner, low)) yield { x, y }
  // For an entry in a legend, which has words where the other places are.
  yield { x: part.right + clear, y: (part.top + part.bottom - h) / 2 }
}

/** Finds the first place that covers nothing it has to stay clear of, if there is one. */
function free(part: Edges, size: { w: number; h: number }, { words, ends, others, bounds }: Around) {
  const all = [...places(part, size)]
  const clearOf = (taken: Edges[]) => all.find(({ x, y }) => {
    const tag = { left: x, top: y, right: x + size.w, bottom: y + size.h }
    return within(tag, bounds) && !taken.some((edges) => meet(tag, edges))
  })
  const marks = [...words, ...ends]
  return clearOf([...marks, ...others]) ?? clearOf(marks)
}

/** Finds the top left corner of a tag for a part. */
export function place(part: Edges, size: { w: number; h: number }, around: Around): Point {
  const [first] = places(part, size)
  return free(part, size, around) ?? first
}

/** Measures in the pixels of a map, which a host can zoom. */
const measureIn = (map: HTMLElement) => {
  const scale = scaleOf(map)
  return ({ left, top, right, bottom }: Edges): Edges =>
    ({ left: left / scale, top: top / scale, right: right / scale, bottom: bottom / scale })
}

/** The parts of the open view that a task changes: those its paths name, and those they go through. */
function changed({ task, root }: Visit) {
  const inside = root.dataset.relayPath + '.'
  const paths = task.paths.filter((path) => path.startsWith(inside))
  return [...new Set(paths.map((path) => path.slice(inside.length).split('.')[0]))].map(decodeURIComponent)
}

/** The edges of the words in a pinned name. The box around them can be crossed, like any other part's. */
function written(pin: Element) {
  const text = document.createRange()
  text.selectNodeContents(pin)
  return [...text.getClientRects()]
}

/** Finds the parts to tag and what is around them. What a story has cropped out of the drawing isn't there. */
function survey(map: HTMLElement, ids: string[]) {
  const drawing = shownDrawing(map)
  // A plan can hold the system that changes, and its tasks never get a tag.
  if (!drawing || map.closest('[data-type=gantt]')) return
  const inMap = measureIn(map)
  const edgesOf = (element: Element) => inMap(element.getBoundingClientRect())
  const seen = edgesOf(drawing)
  // The legend of a wide sequence is a drawing of its own, which stays in sight under the one that scrolls.
  const legend = map.querySelector(`:scope > div[data-layout="${drawing.dataset.layout}"]`)
  const pins = [...map.querySelectorAll('[data-pin]')]
  const drawn = (selector: string) =>
    [...drawing.querySelectorAll(selector)].map(edgesOf).filter((edges) => meet(edges, seen))
  const { left, top } = edgesOf(map)
  const start = { x: left + map.clientLeft - map.scrollLeft, y: top + map.clientTop - map.scrollTop }
  // A map that scrolls cuts off what is above it. At the sides a tag would make the page or the map scroll.
  const roof = map.classList.contains(roomy) ? -Infinity : start.y
  const bounds = {
    left: Math.max(start.x, seen.left - reach),
    top: Math.max(roof, Math.min(seen.top, ...pins.map((pin) => edgesOf(pin).top)) - reach),
    right: Math.min(start.x + Math.max(map.clientWidth, seen.right - seen.left), seen.right + reach),
    bottom: seen.bottom,
  }
  const parts = ids.flatMap((id) => {
    const outline = partIn(map, id)
    if (!outline) return []
    if (legend?.contains(outline)) {
      // A swatch is narrower than a tag, so its name counts as part of it.
      return { id, part: edgesOf(outline.closest('[data-group]')!), bounds: edgesOf(legend) }
    }
    const part = edgesOf(outline)
    return pins.includes(outline) || meet(part, seen) ? { id, part, bounds } : []
  })
  return {
    start,
    parts,
    words: [...drawn('text'), ...pins.flatMap(written).map(inMap), ...[...legend?.querySelectorAll('text') ?? []].map(edgesOf)],
    ends: drawn('[data-terminal]'),
    marks: drawn('[data-terminal] *'),
    faces: [...drawn('[data-node] .face'), ...pins.map(edgesOf)],
  }
}

/** Makes a tag. When its part opens, so does the tag. The keyboard has the button for that already. */
function make({ x, y }: Point, opener: HTMLElement | null) {
  const tag = document.createElement('span')
  tag.className = 'relay-tag'
  tag.ariaHidden = 'true'
  tag.innerHTML =
    '<svg><path d="M11 0H79q3 0 3 3V19q0 3 -3 3H11L0 11Z"/><circle cx="12" cy="11" r="2.5"/></svg>Changes'
  tag.style.left = x + 'px'
  tag.style.top = y + 'px'
  if (opener) {
    tag.classList.add('relay-opens')
    tag.onclick = () => opener.click()
  }
  return tag
}

/** Puts a tag on every part of the open view that the task changes, and returns what takes them off. */
export function tags(visit: Visit): () => void {
  const { root } = visit
  let shown: HTMLElement[] = []
  let map = openMap(root)
  function clean() {
    for (const tag of shown) tag.remove()
    shown = []
    map.classList.remove(roomy)
  }
  function draw() {
    clean()
    map = openMap(root)
    const scrolls = map.scrollWidth > map.clientWidth || map.scrollHeight > map.clientHeight
    map.classList.toggle(roomy, !scrolls)
    const found = survey(map, changed(visit))
    if (!found) return
    const { start, parts, words, ends, marks, faces } = found
    for (const { id, part, bounds } of parts) {
      // A group has its own parts inside it, and its tag can reach over those.
      const others = faces.filter((face) => !within(face, part))
      const around = { words, ends, others, bounds }
      // Both ends of a link are one group. When it leaves no room, a tag can go between them.
      const { x, y } = free(part, size, around) ?? place(part, size, { ...around, ends: marks })
      words.push({ left: x, top: y, right: x + size.w, bottom: y + size.h })
      shown.push(make({ x: x - start.x, y: y - start.y }, openerOf(map, id)))
    }
    map.append(...shown)
  }
  const resize = new ResizeObserver(draw)
  function follow() {
    resize.disconnect()
    resize.observe(openMap(root))
    draw()
  }
  root.addEventListener('relay-view', follow)
  // The figure sends the first and a map the second, and they don't bubble. A legend stays put when its map scrolls.
  for (const type of ['relay-draw', 'scroll']) root.addEventListener(type, draw, true)
  follow()
  return () => {
    resize.disconnect()
    root.removeEventListener('relay-view', follow)
    for (const type of ['relay-draw', 'scroll']) root.removeEventListener(type, draw, true)
    clean()
  }
}
