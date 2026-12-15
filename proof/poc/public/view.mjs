/** One live root, one static interior. Preserve the exact painted parent frame. */
import { settledTime } from './clock.mjs'
import { draw } from './draw.mjs'
import { controls } from './controls.mjs'
const element = (id) => document.getElementById(id)

/** Mount a successfully compiled document, optionally restoring a resized view. */
export function mount({ root, child }, saved) {
  const path = element('path'),
    drawing = element('drawing'),
    back = element('back')
  let clock,
    checkpoint = saved?.checkpoint,
    inside = saved?.inside ?? false
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  // The parent clock is disposed while the reader is inside the child.
  function settleParent() {
    if (!inside || !checkpoint || !preference.matches) return
    const time = settledTime(root.story, checkpoint.time)
    checkpoint = { ...checkpoint, time, since: time, reduced: true }
  }
  function snapshot() {
    return { inside, checkpoint: clock?.snapshot() ?? checkpoint }
  }
  function show() {
    const view = inside ? child : root
    path.hidden = !child
    back.hidden = !inside
    path.querySelector('span').textContent = inside ? root.title + '  /  ' + child.title : root.title
    element('summary').textContent = view.summary
    element('player').hidden = !view.story
    drawing.replaceChildren()
    const paint = draw(drawing, view, open)
    clock = view.story ? controls(view, paint, checkpoint) : null
  }
  function open(id) {
    if (!child || inside || !root.nodes.some((n) => n.id === id && n.inside)) return
    checkpoint = clock?.snapshot()
    clock?.destroy()
    inside = true
    show()
    back.focus({ preventScroll: true })
    path.scrollIntoView({ block: 'nearest' })
  }
  back.onclick = () => {
    if (!inside) return
    inside = false
    show()
    drawing.querySelector('[role="button"]')?.focus({ preventScroll: true })
  }
  if (inside && !checkpoint?.reduced) settleParent()
  show()
  if (child) preference.addEventListener('change', settleParent)
  return {
    snapshot,
    destroy() {
      clock?.destroy()
      preference.removeEventListener('change', settleParent)
      back.onclick = null
      element('steps').replaceChildren()
      element('play').onclick = element('replay').onclick = element('time').oninput = null
      drawing.replaceChildren()
    },
  }
}
