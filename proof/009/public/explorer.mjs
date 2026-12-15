/** Own a single connected diagram, its visit stack and its independent story checkpoints. */
import { capture, transition } from './zoom.mjs'
import { navigation } from './outline.mjs'
import { controls } from './controls.mjs'
import { draw } from './draw.mjs'
import { settledTime } from './clock.mjs'

/** Mount a root into a fresh shadow tree with no document-wide control IDs. */
export function explore(host, root, styles) {
  const scope = host.attachShadow({ mode: 'open' })
  scope.adoptedStyleSheets = styles
  scope.append(document.getElementById('figure').content.cloneNode(true))
  const get = (id) => scope.getElementById(id)
  const drawing = get('drawing')
  const views = new Map(root.views.map((view) => [view.path, view]))
  const scrolls = new Map(),
    checkpoints = new Map(),
    history = []
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let clock,
    layouts,
    current = root.path,
    entrance,
    disconnected = false
  const location = navigation(scope, views, go, back)
  function announce() {
    const label = get('crumbs').getAttribute('aria-label')
    if (label !== get('announce').textContent) get('announce').textContent = label
  }
  function cancelEntrance() {
    // A cancel event would arrive after the next view has already measured the old height.
    entrance?.animation.cancel()
    entrance?.cleanup?.()
    entrance = null
  }
  function freeze() {
    if (layouts)
      scrolls.set(current, { left: drawing.scrollLeft, top: drawing.scrollTop, width: host.dataset.width })
    if (clock) {
      checkpoints.set(current, clock.snapshot())
      clock.destroy()
      clock = null
    }
    cancelEntrance()
    get('play').onclick = get('time').oninput = get('replay').onclick = null
  }
  function settle() {
    if (!motion.matches) return
    cancelEntrance()
    announce()
    for (const [path, checkpoint] of checkpoints) {
      const time = checkpoint.inspected
        ? checkpoint.time
        : settledTime(views.get(path).story, checkpoint.time)
      checkpoints.set(path, { ...checkpoint, time, since: time, reduced: true })
    }
  }
  motion.addEventListener('change', settle)
  // Operating the entering player is a visit even during the short transition.
  function finishEntrance() {
    if (!entrance) return
    cancelEntrance()
    announce()
  }
  for (const event of ['click', 'input', 'focusin'])
    get('player').addEventListener(event, finishEntrance, true)
  function go(path, origin) {
    if (disconnected || !views.has(path)) return
    if (path === current) {
      get('explore').focus()
      return
    }
    const index = history.findLastIndex((visit) => visit.path === path)
    if (current.startsWith(path + '.')) {
      if (index >= 0) return back(index)
      // An ancestor can be reached directly from the tree without ever opening its parent.
      while (history.at(-1)?.path.startsWith(path + '.')) history.pop()
    } else if (origin !== 'outline' || entrance?.animation.playState !== 'running') {
      history.push({
        path: current,
        trigger: origin === 'outline' ? 'explore' : { id: path.split('.').at(-1) },
      })
    }
    navigate(path, 'heading')
  }
  function back(index) {
    if (!history.length || disconnected) return
    const visit = history.splice(Number.isInteger(index) ? index : history.length - 1)[0]
    navigate(visit.path, visit.trigger)
  }
  function navigate(path, target) {
    const outward = current.split('.').slice(0, -1).join('.') === path
    const inward = path.split('.').slice(0, -1).join('.') === current
    freeze()
    const previous = !motion.matches && capture(drawing, inward ? path.split('.').at(-1) : undefined)
    const returningTo = outward ? current.split('.').at(-1) : undefined
    current = path
    show(target, previous, returningTo)
  }
  function enter(target, previous, returningTo) {
    const heading = get('crumbs')
    const trigger =
      target === 'explore'
        ? get('explore')
        : [...drawing.querySelectorAll('[data-node],[data-group]')].find(
            (el) => target?.id && (el.dataset.node === target.id || el.dataset.group === target.id),
          )
    const focus = trigger || heading
    focus.focus({ preventScroll: true })
    // Keep a visible header still on short hops. Give a long interior the available viewport.
    if (
      get('path').getBoundingClientRect().top < 0 ||
      (target === 'heading' && drawing.getBoundingClientRect().bottom > innerHeight)
    )
      get('preview').scrollIntoView({ block: 'start' })
    if (focus !== heading) focus.scrollIntoView({ block: 'nearest' })
    if (!motion.matches)
      entrance = transition(drawing, previous, capture(drawing, returningTo), !!returningTo)
  }
  function show(target, previous, returningTo) {
    const view = views.get(current)
    const { geometry, error } = layouts.get(current)
    get('steps').replaceChildren()
    host.dataset.path = current
    location(view, views.get(history.at(-1)?.path))
    get('summary').textContent = view.summary
    get('player').hidden = !view.story || !!error
    drawing.scrollTo(0, 0)
    drawing.removeAttribute('tabindex')
    drawing.removeAttribute('aria-label')
    drawing.removeAttribute('role')
    const reader = scope.querySelector('.reader')
    reader.classList.remove('beside')
    if (error) {
      drawing.setAttribute('role', 'alert')
      drawing.textContent =
        'Line ' + error.line + ', column ' + error.column + ' · ' + error.message + ' ' + error.repair
    } else {
      if (geometry.width > Number(host.dataset.width)) {
        drawing.tabIndex = 0
        drawing.setAttribute('role', 'region')
        drawing.setAttribute(
          'aria-label',
          (view.title || 'Diagram') + ' · Scroll to explore the full diagram',
        )
      }
      const paint = draw(drawing, { ...view, geometry }, (id) => go(view.path + '.' + id, { id }))
      if (drawing.hasAttribute('tabindex')) {
        // An asymmetric graph may have no entry points in the leftmost phone column.
        const incoming = new Set(view.edges.map((edge) => edge.to))
        const starts = geometry.boxes.filter((b) => !incoming.has(b.id)).sort((a, b) => a.y - b.y)
        const top = starts.filter((b) => b.y < starts[0].y + 150)
        if (top.length) {
          const center = (Math.min(...top.map((b) => b.x)) + Math.max(...top.map((b) => b.x + b.w))) / 2
          drawing.scrollLeft = Math.round(center - drawing.clientWidth / 2)
        }
      }
      if (view.story) {
        // Reclaim empty margins on tall drawings for the playback inspector, at 1:1 scale.
        const svg = drawing.querySelector('svg')
        const bounds = svg.getBBox()
        const fit = Math.ceil(bounds.width) + 36
        if (geometry.height > 480 && fit + 362 <= Number(host.dataset.width)) {
          reader.classList.add('beside')
          reader.style.setProperty('--drawing-width', fit + 'px')
          svg.setAttribute('width', fit)
          svg.setAttribute('viewBox', [Math.floor(bounds.x) - 18, 0, fit, geometry.height].join(' '))
        }
        clock = controls(scope, view, paint, checkpoints.get(current), (id) =>
          go(view.path + '.' + id, { id }),
        )
      }
    }
    const scroll = scrolls.get(current)
    if (scroll?.width === host.dataset.width) drawing.scrollTo(scroll.left, scroll.top)
    if (target) enter(target, previous, returningTo)
    if (entrance?.animation.playState === 'running') {
      const visit = entrance
      visit.animation.onfinish = () => {
        if (entrance === visit) {
          entrance = null
          announce()
        }
      }
    } else announce()
  }
  return {
    reflow(width, records) {
      if (disconnected || host.dataset.width === String(width)) return
      freeze()
      layouts = new Map(records.filter((r) => r.root === root.id).map((r) => [r.path, r]))
      host.dataset.width = width
      show()
    },
    destroy() {
      disconnected = true
      freeze()
      motion.removeEventListener('change', settle)
      host.remove()
    },
  }
}
