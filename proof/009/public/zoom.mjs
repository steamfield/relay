/** Read the drawing before switching views. Keep the old SVG, never its player. */
export function capture(drawing, id) {
  const svg = drawing.querySelector('svg')
  if (!svg) return
  const part =
    id &&
    [...svg.querySelectorAll('[data-node],[data-group]')].find(
      (el) => (el.dataset.node || el.dataset.group) === id,
    )
  const face = part?.querySelector('.face, .enclosure') ?? part
  return {
    svg,
    canvas: drawing.getBoundingClientRect(),
    height: drawing.closest('#preview').getBoundingClientRect().height,
    graphic: svg.getBoundingClientRect(),
    anchor: face?.getBoundingClientRect(),
    index: part ? [...svg.children].indexOf(part) : -1,
  }
}

function box(rect, origin) {
  return {
    left: rect.x - origin.x + 'px',
    top: rect.y - origin.y + 'px',
    width: rect.width + 'px',
    height: rect.height + 'px',
  }
}

// Keep temporary SVG copies out of the live view's selectors, tab order and accessibility tree.
function layer(parent, className) {
  const element = document.createElement('div')
  element.className = className
  parent.append(element)
  return element
}

function picture(parent, scene, styles) {
  const layer = parent.attachShadow({ mode: 'closed' })
  layer.adoptedStyleSheets = styles
  const svg = scene.svg.isConnected ? scene.svg.cloneNode(true) : scene.svg
  Object.assign(svg.style, { position: 'absolute', ...box(scene.graphic, scene.canvas) })
  layer.append(svg)
  return svg
}

/** Move the whole system through the selected plate. Reverse the camera path on return. */
export function transition(drawing, previous, destination, outward) {
  const parent = outward ? destination : previous
  const child = outward ? previous : destination
  const anchor = parent?.anchor
  if (
    !anchor ||
    !child ||
    anchor.bottom <= Math.max(0, parent.canvas.top) ||
    anchor.top >= Math.min(innerHeight, parent.canvas.bottom) ||
    anchor.right <= parent.canvas.left ||
    anchor.left >= parent.canvas.right
  ) {
    return {
      animation: drawing.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' }),
    }
  }

  const scope = drawing.getRootNode()
  const preview = scope.getElementById('preview')
  const stage = layer(preview, 'zoom-stage')
  stage.style.top =
    scope.getElementById('path').getBoundingClientRect().bottom - preview.getBoundingClientRect().top + 'px'
  stage.inert = true
  stage.setAttribute('aria-hidden', 'true')
  const origin = stage.getBoundingClientRect()
  const background = layer(stage, 'zoom-parent')
  const content = layer(stage, 'zoom-content')
  const x = anchor.x + anchor.width / 2
  const y = anchor.y + anchor.height / 2
  // Aim at the visible page of a tall interior, even when the rest extends below the fold.
  const centerX = child.canvas.x + child.canvas.width / 2
  const centerY = (child.canvas.top + Math.min(child.canvas.bottom, innerHeight)) / 2
  const dx = centerX - x
  const dy = centerY - y
  function place(layer, scene, focusX, focusY) {
    Object.assign(layer.style, box(scene.canvas, origin), {
      transformOrigin: focusX - scene.canvas.x + 'px ' + (focusY - scene.canvas.y) + 'px',
    })
    return picture(layer, scene, scope.adoptedStyleSheets)
  }
  const map = place(background, parent, x, y)
  place(content, child, centerX, centerY)

  const duration = outward ? 470 : 540
  const timing = { duration, easing: 'cubic-bezier(.41,0,.36,1)' }
  const tracks = []
  function track(element, frames) {
    if (outward) {
      frames.reverse()
      for (const frame of frames) frame.offset = 1 - frame.offset
    }
    tracks.push(element.animate(frames, { ...timing, fill: 'both' }))
  }

  // Clear the label before the interior comes into focus. Leave its real outline attached to the map.
  for (const el of map.children[parent.index].children) {
    if (el.matches('.face, .enclosure')) continue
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
  // Each keyframe moves both maps through the same point, with the child's scale catching up at the end.
  const path = [
    // time, pan, parent scale and opacity, child scale and opacity
    [0, 0, 1, 1, 1 / zoom, 0],
    [0.25, 0.36, zoom ** 0.26, 1, 0.28, 0],
    [0.42, 0.6, zoom ** 0.52, 0.9, 0.38, 0],
    [0.58, 0.8, zoom ** 0.77, 0.38, 0.56, 0.82],
    [0.74, 0.93, zoom ** 0.94, 0, 0.78, 1],
    [1, 1, zoom, 0, 1, 1],
  ]
  function camera(offset, pan, scale, opacity) {
    return {
      offset,
      transform: 'translate(' + dx * pan + 'px,' + dy * pan + 'px) scale(' + scale + ')',
      opacity,
    }
  }
  track(
    background,
    path.map(([t, pan, scale, opacity]) => camera(t, pan, scale, opacity)),
  )
  track(
    content,
    path.map(([t, pan, , , scale, opacity]) => camera(t, pan - 1, scale, opacity)),
  )
  // Keep the surrounding article from jumping and reveal the destination controls after the map.
  if (previous.height !== destination.height) {
    tracks.push(
      preview.animate([{ height: previous.height + 'px' }, { height: destination.height + 'px' }], timing),
    )
  }
  for (const el of [scope.querySelector('.reader'), scope.getElementById('summary')]) {
    tracks.push(el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], timing))
  }
  const entrance = drawing.animate([{ opacity: 0 }, { opacity: 0 }], { duration })
  // All paths, including reflow, a second jump and a live preference change, release the copies.
  function cleanup() {
    for (const track of tracks) track.cancel()
    stage.remove()
  }
  entrance.addEventListener('finish', cleanup)
  return { animation: entrance, cleanup }
}
