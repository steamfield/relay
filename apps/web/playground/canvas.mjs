/** Shows the preview at the size of a desktop page or a phone, and zooms and pans it. */

/** The room a page gives a diagram, with the padding of `.pg-article` around it. */
const padding = 32
const widths = { phone: 343 + padding, desktop: 1088 + padding }
const least = 0.2
const most = 4
/** A pointer that moves less than this has clicked. */
const slack = 4

/**
 * The sheet is laid out at the width of its size and then scaled, so a small pane still shows the desktop drawing.
 * Without a zoom of its own it's scaled down to fit the pane, and never up.
 */
export function mountCanvas({ canvas, article: sheet, sizes, zoomOut, zoomIn, zoomFit }, size, onSize) {
  const buttons = [...sizes.querySelectorAll('button')]
  let zoom = null
  let shown = 1

  /** The desktop size grows for a drawing that needs more, or its phone drawing would show there. */
  function widthOf() {
    if (size === 'auto') return canvas.clientWidth
    if (size === 'phone') return widths.phone
    const needs = [...sheet.querySelectorAll('.relay-map[data-fit]')].map((map) => +map.dataset.fit + padding)
    return Math.max(widths.desktop, ...needs)
  }

  function apply() {
    const room = canvas.clientWidth
    if (!room) return
    const width = widthOf()
    shown = zoom ?? Math.min(1, room / width)
    const plain = size === 'auto' && shown === 1
    canvas.classList.toggle('pg-sized', !plain)
    sheet.style.width = plain ? '' : width + 'px'
    sheet.style.zoom = plain ? '' : shown
    zoomFit.textContent = Math.round(shown * 100) + '%'
    zoomOut.disabled = shown <= least
    zoomIn.disabled = shown >= most
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.value === size))
  }

  /** Zooms around a point of the window, which keeps the same part of the drawing under it. */
  function zoomTo(next, x, y) {
    const pane = canvas.getBoundingClientRect()
    x ??= pane.left + pane.width / 2
    y ??= pane.top
    const before = sheet.getBoundingClientRect()
    const [across, down] = [(x - before.left) / before.width, (y - before.top) / before.height]
    zoom = Math.min(most, Math.max(least, next))
    apply()
    const after = sheet.getBoundingClientRect()
    // The browser cuts a fraction off, which would add up over a pinch.
    canvas.scrollLeft += Math.round(after.left + across * after.width - x)
    canvas.scrollTop += Math.round(after.top + down * after.height - y)
  }

  function setSize(next) {
    size = next
    zoom = null
    apply()
    canvas.scrollLeft = 0
    onSize(size)
  }
  for (const button of buttons) button.onclick = () => setSize(button.value)
  zoomOut.onclick = () => zoomTo(shown / 1.25)
  zoomIn.onclick = () => zoomTo(shown * 1.25)
  zoomFit.onclick = () => {
    zoom = null
    apply()
  }

  // A pinch on a trackpad arrives as a wheel with Ctrl held. Safari has events of its own for it.
  canvas.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    const pixels = event.deltaMode ? event.deltaY * 16 : event.deltaY
    zoomTo(shown * Math.exp(-Math.max(-50, Math.min(50, pixels)) / 100), event.clientX, event.clientY)
  }, { passive: false })
  let pinched = 1
  canvas.addEventListener('gesturestart', (event) => {
    event.preventDefault()
    pinched = shown
  })
  canvas.addEventListener('gesturechange', (event) => {
    event.preventDefault()
    zoomTo(pinched * event.scale, event.clientX, event.clientY)
  })

  // Dragging the drawing or the space around it moves the sheet. Words and controls around the drawing keep their own behavior.
  canvas.addEventListener('pointerdown', (event) => {
    const { target, clientX, clientY, pointerId } = event
    if (event.button || event.pointerType !== 'mouse' || !canvas.classList.contains('pg-sized')) return
    // A part that opens a diagram is a button in the drawing. A press on it can still turn into a drag.
    if (target !== canvas && target !== sheet && !target.closest('.relay-map')) return
    const { scrollLeft, scrollTop } = canvas
    // A press on the scrollbar is also a press on the canvas.
    const box = canvas.getBoundingClientRect()
    if (clientX > box.left + canvas.clientWidth || clientY > box.top + canvas.clientHeight) return
    let moved = false
    const over = new AbortController()
    const { signal } = over
    canvas.addEventListener('pointermove', (move) => {
      const [x, y] = [move.clientX - clientX, move.clientY - clientY]
      if (!moved && Math.hypot(x, y) < slack) return
      if (!moved) {
        moved = true
        canvas.setPointerCapture(pointerId)
        canvas.classList.add('pg-panning')
        getSelection()?.empty()
      }
      canvas.scrollTo(scrollLeft - x, scrollTop - y)
    }, { signal })
    const stop = () => {
      over.abort()
      canvas.classList.remove('pg-panning')
      // The click that ends a drag isn't meant for the part under it.
      if (moved) {
        const swallow = (click) => click.stopPropagation()
        canvas.addEventListener('click', swallow, { capture: true, once: true })
        setTimeout(() => canvas.removeEventListener('click', swallow, true))
      }
    }
    canvas.addEventListener('pointerup', stop, { signal })
    canvas.addEventListener('pointercancel', stop, { signal })
  })

  const resize = new ResizeObserver(apply)
  resize.observe(canvas)
  apply()
  return { apply, destroy: () => resize.disconnect() }
}
