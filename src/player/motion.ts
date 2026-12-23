/** Draws the moving marks over a frame and updates their positions. */
import { variable } from '../color/variables.js'
import type { Frame } from '../story/index.js'
import type { Paint } from './types.js'
import type { Diagram, Transfer } from '../contract.js'

type Mode = Parameters<Paint>[1]

function mark(
  parent: SVGElement,
  name: 'circle' | 'path',
  property: 'fill' | 'stroke',
  token: 'action' | 'attention',
  attrs: Record<string, string | number>,
) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name)
  node.setAttribute('data-' + property, token)
  node.setAttribute(property, 'var(' + variable(token) + ')')
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value))
  parent.append(node)
  return node
}

// Sample the rounded, rendered stroke. Corners shorten it relative to the layout polyline.
function flight(svg: SVGSVGElement, route: SVGGElement, { key, tone }: Transfer, trail: boolean) {
  const path = route.querySelector('path')!
  const length = path.getTotalLength()
  const token = tone ? 'attention' : 'action'
  const trace = trail && mark(route, 'path', 'stroke', token, {
    d: path.getAttribute('d')!,
    fill: 'none',
    'stroke-width': 2.75,
  })
  const halo = mark(svg, 'circle', 'fill', token, { opacity: 0.16 })
  const dot = mark(svg, 'circle', 'fill', token, { 'data-packet': key })
  return (offset: number, progress: number, reverse: boolean) => {
    const point = path.getPointAtLength(offset * length)
    if (trace) {
      trace.setAttribute('stroke-dasharray', progress * length + ' ' + length)
      trace.setAttribute('stroke-dashoffset', String(reverse ? -offset * length : 0))
    }
    for (const node of [dot, halo]) {
      node.setAttribute('cx', String(point.x))
      node.setAttribute('cy', String(point.y))
    }
    const lift = Math.sin(Math.PI * progress)
    dot.setAttribute('r', String(3.5 + lift * 1.8))
    halo.setAttribute('r', String(5 + lift * 5))
  }
}

/** A drawing can choose how packets travel and which deliveries stay marked. */
export type Motion = (
  scene: Diagram,
  first: Frame,
  fly: (transfer: Transfer, trail: boolean) => ReturnType<typeof flight>,
  arrival: (transfer: Transfer) => SVGElement,
) => Paint

/** Build marks only at phase boundaries. A normal frame updates just packet positions and rings. */
export function animate(
  svg: SVGSVGElement,
  scene: Diagram,
  layout: 'wide' | 'compact',
  first: Frame,
  motion: Motion = pulses,
) {
  const routes = new Map(
    [...svg.querySelectorAll<SVGGElement>('g[data-route]')].map((r) => [r.dataset.route, r]),
  )
  const fly = (t: Transfer, trail: boolean) => flight(svg, routes.get(t.key)!, t, trail)
  function arrival(t: Transfer) {
    const points = scene.layouts[layout].routes.find((r) => r.key === t.key)!.points
    const { x, y } = t.reverse ? points[0] : points.at(-1)!
    return mark(svg, 'circle', 'stroke', t.tone ? 'attention' : 'action', {
      cx: x,
      cy: y,
      fill: 'none',
      'stroke-width': 2,
      'data-arrival': t.key,
    })
  }
  return motion(scene, first, fly, arrival)
}

const pulses: Motion = (scene, first, fly, arrival) => {
  const paths = first.flights.map((t) => fly(t, true))
  const phase = scene.story!.steps.find((s) => s.id === first.step)!.timed.findLast((p) => p.arrive <= first.t)
  let rings: SVGElement[] | undefined
  return (frame: Frame, mode: Mode) => {
    if (mode.reduced) return
    for (const [i, t] of frame.flights.entries()) paths[i](t.routeOffset, t.progress, t.reverse)
    const age = phase ? frame.t + (mode.accent ?? 0) - phase.arrive : Infinity
    if (!phase || phase.arrive <= mode.since || age >= 300) {
      rings?.forEach((el) => el.remove())
      rings = undefined
      return
    }
    const strength = (1 - age / 300) ** 2
    rings ??= phase.transfers.map(arrival)
    for (const ring of rings) {
      ring.setAttribute('r', String(14 - 10 * strength))
      ring.setAttribute('opacity', String(0.75 * strength))
    }
  }
}
