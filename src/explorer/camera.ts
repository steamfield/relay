/** Captures the two maps and moves between them as a view opens or closes. */
import { modeVariable, variable } from '../color/variables.js'
import { light, type Token } from '../render/ink.js'
import { visibleSvg } from './targets.js'

/** Save a still of the live frame before the old player releases its drawing. */
export function capture(root: HTMLElement, map: HTMLElement, id?: string) {
  const svg = visibleSvg(map)
  // A plan in sections is several drawings, so there is no single one to zoom.
  if (!svg?.viewBox) return
  const name = id && CSS.escape(id)
  const part = name && svg.querySelector('[data-node="' + name + '"], [data-group="' + name + '"]')
  const face = part && part.querySelector('.face')
  const copy = svg.cloneNode(true) as SVGSVGElement
  for (const element of [
    copy,
    ...Array.from(copy.querySelectorAll('[id],[data-node],[data-group],[data-packet]')),
  ]) {
    for (const key of ['id', 'data-layout', 'data-node', 'data-group', 'data-packet'])
      element.removeAttribute(key)
  }
  return {
    copy,
    graphic: svg.getBoundingClientRect(),
    canvas: map.getBoundingClientRect(),
    height: root.getBoundingClientRect().height,
    anchor: face ? face.getBoundingClientRect() : undefined,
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
    anchor.top >= Math.min(innerHeight, parent.canvas.bottom) ||
    anchor.right <= parent.canvas.left ||
    anchor.left >= parent.canvas.right
  ) {
    tracks.push(figure.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }))
    tracks[0].onfinish = complete
    return cancel
  }
  stage.className = 'relay-camera'
  stage.dataset.theme = figure.dataset.theme
  // A standalone figure can supply a palette even when the section has none.
  const paper = modeVariable('light', 'paper')
  if (figure.style.getPropertyValue(paper) && !getComputedStyle(root).getPropertyValue(paper)) {
    const colors = getComputedStyle(figure)
    for (const token of Object.keys(light) as Token[]) {
      const name = variable(token)
      stage.style.setProperty(name, colors.getPropertyValue(name))
    }
  }
  stage.inert = true
  stage.setAttribute('aria-hidden', 'true')
  root.append(stage)
  const origin = stage.getBoundingClientRect()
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
  const centerY = (child.canvas.top + Math.min(innerHeight, child.canvas.bottom)) / 2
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
