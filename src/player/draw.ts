/** Keeps the live drawing in sync with the current step and the space available. */
import { labelLine } from '../outline.js'
import type { Diagram } from '../contract.js'
import { partsWithin } from '../groups.js'
import type { Paint } from './types.js'
import { drawing } from '../render/drawing.js'
import { drawings, playerFor, prints } from './playable.js'
import { windowFor } from '../render/window.js'
import { animate } from './motion.js'
import { highest, openAtStart } from './start.js'

/**
 * Crop only unused top and bottom bands. Never change route coordinates during a step.
 *
 * @param more - Parts and groups to keep besides the step's own, and heights to include.
 */
export function focusView(
  scene: Diagram, step: string, svg: SVGSVGElement, more: { parts: string[]; extents: number[] } = { parts: [], extents: [] },
) {
  const focus = scene.focus.find((f) => f.steps.includes(step))!
  const g = scene.layouts.compact
  const nodes = new Set([...focus.nodes, ...more.parts])
  // A board mirrors the state of its workers. Retain it with the rows it explains.
  for (const n of scene.nodes) if (n.rows.some((id) => nodes.has(id))) nodes.add(n.id)
  const routes = new Set(focus.routes)
  const extents = g.boxes.filter((b) => nodes.has(b.id)).flatMap((b) => [b.y, b.y + b.h])
  extents.push(...more.extents)
  for (const route of g.routes) {
    if (!routes.has(route.key)) continue
    for (const pt of route.points) extents.push(pt.y)
    if (route.label) {
      const { y, lines } = route.label
      extents.push(y - labelLine, y + labelLine * ((lines?.length ?? 1) - 1))
    }
    const note = route.messages?.find((m) => m.step === step)
    if (note?.y) extents.push(note.y - 15)
  }
  for (const group of g.groups) {
    if (nodes.has(group.id) || partsWithin(scene.groups, group.id).some((id) => nodes.has(id)))
      extents.push(group.headingY - 15, group.headingY + 5)
  }
  const from = Math.max(0, Math.min(...extents) - 10)
  const end = Math.min(g.height, Math.max(...extents) + 10)
  const bounds = svg.viewBox.baseVal
  svg.setAttribute('viewBox', [bounds.x, from, bounds.width, end - from].join(' '))
  svg.setAttribute('height', String(end - from))
  for (const part of svg.querySelectorAll<SVGGElement>('[data-node]'))
    if (!nodes.has(part.dataset.node!)) part.style.opacity = '0.24'
  for (const route of svg.querySelectorAll<SVGGElement>('[data-route],[data-terminal]'))
    if (!routes.has((route.dataset.route ?? route.dataset.terminal)!)) route.style.opacity = '0.25'
  return nodes.size
}

/** The player retains one live SVG. Its original poster is detached for print and teardown. */
export function painter(figure: HTMLElement, stage: HTMLElement, map: HTMLElement, scene: Diagram) {
  const type = playerFor(scene)
  const follow = type.follow?.(scene, map)
  const wide = windowFor(scene, scene.layouts.wide)
  const narrow = windowFor(scene, scene.layouts.compact)
  const scheme = figure.dataset.mode === 'dark' ? 'dark' : 'light'
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'relay-scope'
  toggle.hidden = true
  map.after(toggle)
  // A phone can show only the parts of one step. The rest are faded or out of the crop.
  const reveal = openAtStart(map, () => highest([...map.querySelectorAll('[data-node]:not([style*=opacity])')]))
  let full = false,
    key = '',
    update: Paint,
    previous: Parameters<Paint> | undefined
  const paint: Paint = (frame, mode) => {
    previous = [frame, mode]
    const width = figure.clientWidth
    const phone = width < 480
    // The rows of a sequence have a phone drawing of their own at any size, and so has a tall state diagram.
    const rows = phone && !!scene.sequence
    const tall = phone && !!type.focus && scene.layouts.wide.height > 440
    const layout = width < wide.width || rows || tall ? 'compact' : 'wide'
    const compact = phone && layout === 'compact' && frame.step !== null &&
      (rows || scene.layouts.compact.height > 440)
    const visible = mode.reduced ? { ...frame, flights: [] } : frame
    const next = [
      frame.step,
      frame.outcomes.length,
      visible.flights.length,
      layout,
      compact,
      full,
      mode.reduced,
    ].join(':')
    if (next !== key) {
      key = next
      const drawingWidth = layout === 'wide' ? wide.width : narrow.width
      const beside = scene.layouts[layout].height > 490 && width > 640 && width >= drawingWidth + 354
      stage.classList.toggle('relay-beside', beside)
      stage.classList.toggle('relay-tall', !beside && scene.layouts[layout].height > 490)
      if (beside) stage.style.setProperty('--relay-drawing-width', drawingWidth + 'px')
      const template = document.createElement('template')
      template.innerHTML = drawing(drawings(), prints, scene, visible, layout, scheme, figure.id)
      const svg = template.content.firstElementChild as SVGSVGElement
      toggle.hidden = !compact
      if (compact) {
        if (type.focus) toggle.textContent = type.focus(scene, visible, svg, full, focusView)
        else {
          const count = full ? scene.nodes.length : focusView(scene, frame.step!, svg)
          toggle.textContent =
            (full ? 'Focus on step' : 'Show full map') + ' · ' + count + ' of ' + scene.nodes.length + ' parts'
        }
        toggle.setAttribute('aria-pressed', String(full))
      }
      // A drawing can include a separate key and names. Keep the explorer's native buttons.
      for (const old of map.querySelectorAll(':scope > :not(button)')) old.remove()
      map.prepend(template.content)
      follow?.(frame, svg)
      // A type that follows its messages scrolls by itself. A hidden map has no width to compare yet.
      if (!type.follow && map.clientWidth) reveal(drawingWidth > map.clientWidth)
      update = animate(svg, scene, layout, visible, type.motion)
      figure.dispatchEvent(new Event('relay-draw'))
    }
    update(visible, mode)
  }
  const redraw = () => {
    if (previous) paint(...previous)
  }
  toggle.onclick = () => {
    full = !full
    redraw()
  }
  let width = figure.clientWidth
  let scheduled = 0
  const observer = new ResizeObserver(() => {
    if (width === figure.clientWidth) return
    // Changing the drawing can change the observed height. Finish the
    // current resize delivery before laying out its replacement.
    if (!scheduled)
      scheduled = requestAnimationFrame(() => {
        scheduled = 0
        width = figure.clientWidth
        key = ''
        redraw()
      })
  })
  observer.observe(figure)
  return {
    paint,
    destroy() {
      previous = undefined
      observer.disconnect()
      if (scheduled) cancelAnimationFrame(scheduled)
      toggle.onclick = null
    },
  }
}
