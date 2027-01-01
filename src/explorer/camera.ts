/** Captures the two maps and moves between them as a view opens or closes. */
import { scaleOf } from '../player/scale.js'
import { lift } from './lift.js'

/** Measures in the pixels of `root`, which a host can zoom. */
const measureIn = (root: HTMLElement) => {
  const scale = scaleOf(root)
  return (element: Element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return new DOMRect(x / scale, y / scale, width / scale, height / scale)
  }
}

/** Save a still of the live frame before the old player releases its drawing. */
export function capture(root: HTMLElement, map: HTMLElement, svg: SVGSVGElement | undefined, id?: string) {
  // A plan in sections is several drawings, so there is no single one to zoom.
  if (!svg?.viewBox) return
  // The view that zooms away has left the pointer behind.
  lift(map)
  const name = id && CSS.escape(id)
  const part = name && svg.querySelector('[data-node="' + name + '"], [data-group="' + name + '"]')
  const face = part && part.querySelector('.face')
  const copy = svg.cloneNode(true) as SVGSVGElement
  const measure = measureIn(root)
  for (const element of [copy, ...copy.querySelectorAll('*')]) {
    for (const key of ['id', 'data-layout', 'data-node', 'data-group', 'data-packet'])
      element.removeAttribute(key)
  }
  return {
    copy,
    graphic: measure(svg),
    canvas: measure(map),
    height: measure(root).height,
    anchor: face ? measure(face) : undefined,
    index: part ? Array.from(svg.children).indexOf(part) : -1,
  }
}
type Scene = NonNullable<ReturnType<typeof capture>>

const box = (rect: DOMRect, origin: DOMRect) => ({
  left: rect.left - origin.left + 'px',
  top: rect.top - origin.top + 'px',
  width: rect.width + 'px',
  height: rect.height + 'px',
})

/** Move both maps through the same point. The toolbar and player stay at normal size. */
export function transition(
  root: HTMLElement,
  figure: HTMLElement,
  before: Scene | undefined,
  after: Scene | undefined,
  outward: boolean,
  complete: () => void,
) {
  const parent = outward ? after : before
  const child = outward ? before : after
  const anchor = parent?.anchor
  const tracks: Animation[] = []
  const windowHeight = innerHeight / scaleOf(root)
  const stage = document.createElement('div')
  function cancel() {
    for (const animation of tracks) {
      animation.onfinish = null
      animation.cancel()
    }
    stage.remove()
  }
  if (
    !anchor ||
    !parent ||
    !child ||
    anchor.bottom <= Math.max(0, parent.canvas.top) ||
    anchor.top >= Math.min(windowHeight, parent.canvas.bottom) ||
    anchor.right <= parent.canvas.left ||
    anchor.left >= parent.canvas.right
  ) {
    tracks.push(figure.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }))
    tracks[0].onfinish = complete
    return cancel
  }
  stage.className = 'relay-camera'
  stage.dataset.mode = figure.dataset.mode
  // A standalone figure can supply a palette even when the section has none.
  const inLight = '--relay-light-'
  if (!getComputedStyle(root).getPropertyValue(inLight + 'paper')) {
    const colors = getComputedStyle(figure)
    for (const name of figure.style) {
      if (!name.startsWith(inLight)) continue
      const drawn = name.replace(inLight, '--relay-')
      stage.style.setProperty(drawn, colors.getPropertyValue(drawn))
    }
  }
  const squares = figure.style.getPropertyValue('--relay-squares')
  if (squares) stage.style.setProperty('--relay-squares', squares)
  stage.inert = true
  stage.setAttribute('aria-hidden', 'true')
  root.append(stage)
  const origin = measureIn(root)(stage)
  function place(scene: Scene, x: number, y: number, name: string) {
    const layer = document.createElement('div')
    layer.className = name
    Object.assign(layer.style, box(scene.canvas, origin), {
      transformOrigin: x - scene.canvas.x + 'px ' + (y - scene.canvas.y) + 'px',
    })
    Object.assign(scene.copy.style, box(scene.graphic, scene.canvas))
    layer.append(scene.copy)
    stage.append(layer)
    return layer
  }
  const x = anchor.x + anchor.width / 2,
    y = anchor.y + anchor.height / 2
  const centerX = child.canvas.x + child.canvas.width / 2
  const centerY = (child.canvas.top + Math.min(windowHeight, child.canvas.bottom)) / 2
  const dx = centerX - x,
    dy = centerY - y
  const background = place(parent, x, y, 'relay-parent')
  const interior = place(child, centerX, centerY, 'relay-interior')
  const duration = outward ? 470 : 540
  const timing = { duration, easing: 'cubic-bezier(.41,0,.36,1)' }
  function track(el: Element, frames: (Keyframe & { offset: number })[]) {
    if (outward) {
      frames.reverse()
      for (const frame of frames) frame.offset = 1 - frame.offset
    }
    tracks.push(el.animate(frames, { ...timing, fill: 'both' }))
  }
  for (const el of Array.from(parent.copy.children[parent.index].children)) {
    if (!el.matches('.face,.shell'))
      track(el, [
        { offset: 0.2, opacity: 1 },
        { offset: 0.41, opacity: 0 },
        { offset: 1, opacity: 0 },
      ])
  }
  const zoom = Math.min(
    8,
    Math.max(4.2, child.canvas.width / anchor.width, (2 * (centerY - child.canvas.top)) / anchor.height),
  )
  // The incoming drawing takes over as the parent outline leaves the viewport.
  const path = [
    // time, pan, parent scale and opacity, child scale and opacity
    [0, 0, 1, 1, 1 / zoom, 0],
    [0.25, 0.36, zoom ** 0.26, 1, 0.28, 0],
    [0.42, 0.6, zoom ** 0.52, 0.9, 0.38, 0],
    [0.58, 0.8, zoom ** 0.77, 0.38, 0.56, 0.82],
    [0.74, 0.93, zoom ** 0.94, 0, 0.78, 1],
    [1, 1, zoom, 0, 1, 1],
  ]
  const camera = (offset: number, pan: number, scale: number, opacity: number) => ({
    offset,
    opacity,
    transform: 'translate(' + dx * pan + 'px,' + dy * pan + 'px) scale(' + scale + ')',
  })
  track(
    background,
    path.map(([t, pan, scale, opacity]) => camera(t, pan, scale, opacity)),
  )
  track(
    interior,
    path.map(([t, pan, , , scale, opacity]) => camera(t, pan - 1, scale, opacity)),
  )
  if (before!.height !== after!.height) {
    tracks.push(root.animate([{ height: before!.height + 'px' }, { height: after!.height + 'px' }], timing))
  }
  tracks.push(figure.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], timing))
  tracks.at(-1)!.onfinish = complete
  return cancel
}
