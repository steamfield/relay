/** Project short delivery accents from story time. Seeking never synthesizes an arrival. */
export const settleMs = 300

/** Return the current delivery and its remaining emphasis, including on a paused frame. */
export function responseAt(step, time, since) {
  if (!step || since === undefined) return
  const phase = step.timed.find(({ arrive }) => arrive > since && time >= arrive && time - arrive < settleMs)
  if (!phase) return
  return { phase, strength: (1 - (time - phase.arrive) / settleMs) ** 2 }
}

/** Trace traveled distance on the measured curve in either direction. */
export function signal(append, group, path, route) {
  const length = path.getTotalLength()
  let trace, point, halo, ring

  function travel(offset, reverse) {
    if (offset === undefined) {
      if (!point) return
      trace.remove()
      point.remove()
      halo.remove()
      point = trace = halo = undefined
      return
    }
    if (!point) {
      trace = append(group, 'path', { class: 'trace', d: path.getAttribute('d') })
      path.after(trace)
      halo = append(group, 'circle', { class: 'halo', opacity: 0.15 })
      point = append(group, 'circle', { 'data-packet': route.key })
    }
    const { x, y } = path.getPointAtLength(offset * length)
    const distance = reverse ? 1 - offset : offset
    trace.setAttribute('stroke-dasharray', distance * length + ' ' + length)
    trace.setAttribute('stroke-dashoffset', reverse ? -offset * length : 0)
    // Round off the launch and catch without changing the packet's velocity.
    const lift = Math.sin(Math.PI * distance)
    for (const mark of [point, halo]) {
      mark.setAttribute('cx', x)
      mark.setAttribute('cy', y)
    }
    point.setAttribute('r', 3.5 + 1.8 * lift)
    halo.setAttribute('r', 5 + 5 * lift)
  }

  return (transfer, response) => {
    travel(transfer?.routeOffset, transfer?.reverse)
    const arrival = response?.phase.transfers.find((t) => t.key === route.key)
    if (!arrival) {
      ring?.remove()
      ring = undefined
      return
    }
    const target = arrival.reverse ? route.points[0] : route.points.at(-1)
    ring ??= append(group, 'circle', { class: 'arrival' })
    ring.setAttribute('cx', target.x)
    ring.setAttribute('cy', target.y)
    ring.setAttribute('r', 14 - 10 * response.strength)
    ring.setAttribute('opacity', response.strength * 0.75)
  }
}
