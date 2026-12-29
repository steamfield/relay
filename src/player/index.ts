import { failure, success, type Diagram, type Result } from '../contract.js'
import { readOptions } from '../read-options.js'
import { controls } from './controls.js'
import { painter } from './draw.js'
import { asksFor, canDraw, canPlay, decodeScene, isMarked, stills } from './playable.js'
import { highest, openAtStart } from './start.js'
import type { Checkpoint, Controller, Options, Internal } from './types.js'

const mounted = new WeakSet<HTMLElement>()
function malformed() {
  return failure(
    'E_PAYLOAD',
    'Invalid figure.',
    'Rebuild the article.',
  )
}

type Targets = Record<'nodes' | 'groups' | 'edges', { id: string }[]> & Partial<Pick<Diagram, 'layouts'>>

/**
 * Tells whether a figure has its two drawings, and in each one every target of a view exactly once.
 * It also checks the figure's ID, which goes into markup.
 *
 * @param view - Left out to check the drawings alone. A view with its layouts also gives the order they are drawn in.
 */
export function drawsAll(figure: HTMLElement, map: HTMLElement, view?: Targets) {
  const copies = map.querySelectorAll(':scope > [id]')
  if (copies.length !== 2 || !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(figure.id)) return false
  return (['wide', 'compact'] as const).every((name) => {
    const svg = map.querySelector(`:scope > [id][data-layout="${name}"]`)
    if (svg?.id !== figure.id + ':' + name) return false
    if (!view) return true
    const matches = (attribute: string, ids: string[], ordered: boolean) => {
      const drawn = [...map.querySelectorAll(`:scope > [data-layout="${name}"] [data-${attribute}]`)]
      const names = drawn.map((el) => el.getAttribute('data-' + attribute))
      return (
        drawn.length === ids.length &&
        drawn.every((el) => el.matches('g')) &&
        ids.every((id, i) => (ordered ? names[i] === id : names.includes(id)))
      )
    }
    const ordered = !!view.layouts
    const links = view.layouts?.[name].routes.map((route) => route.key) ?? view.edges.map((edge) => edge.id)
    const idsOf = (items: { id: string }[]) => items.map((item) => item.id)
    return (
      matches('node', idsOf(view.nodes), ordered) &&
      // Outer groups are painted first and the legend can hold one, so theirs can differ.
      matches('group', idsOf(view.groups), false) &&
      matches('route', links, ordered) &&
      matches('terminal', links, ordered)
    )
  })
}

/**
 * @param played - Whether the figure has a story, which this page has no code for.
 * @param checkpoint - Where the reader was. It's kept for the next copy, which may have the code.
 */
function staticMap(figure: HTMLElement, played: boolean, checkpoint: Checkpoint = { time: 0, poster: true }): Controller {
  const map = figure.querySelector<HTMLElement>('.relay-map')!
  // An asymmetric map can otherwise open onto a blank column on a narrow screen.
  const reveal = openAtStart(map, () => highest([...map.querySelectorAll('[data-node] .face')]))
  const center = () => reveal(map.scrollWidth > map.clientWidth)
  // A plan reads from its left edge.
  const observer = !figure.closest('[data-relay-root], [data-type=gantt]') && new ResizeObserver(center)
  if (observer) {
    observer.observe(map)
    center()
  }
  const stop = stills[figure.dataset.type!]?.(figure)
  const noop = () => {
    if (!mounted.has(figure) || dead)
      return failure('E_LIFECYCLE', 'Session ended.', 'Use the current session.')
    return !played && (canPlay(figure) || figure.dataset.type === 'picture')
      ? failure('E_INPUT', 'This diagram has no story.', 'Select a figure with steps.')
      : failure('E_UNSUPPORTED', 'The code that plays this diagram isn’t loaded.', 'Await loadPlayers before mounting.')
  }
  let dead = false
  let following: ReturnType<typeof import('./trace.js').trace> | undefined
  if (!played && map.querySelector('[data-route][data-from]')) {
    // If the optional download fails the published map still works.
    import('./trace.js').then(({ trace }) => {
      if (!dead) following = trace(figure, map)
    }, () => {})
  }
  return {
    play: noop,
    pause: noop,
    replay: noop,
    seek: noop,
    select: noop,
    snapshot: () => checkpoint,
    destroy() {
      if (dead) return
      mounted.delete(figure)
      dead = true
      if (observer) observer.disconnect()
      following?.destroy()
      stop?.()
    },
  }
}

/** Direct consumer entry. The explorer additionally supplies the saved cursor and a navigation action. */
export function mount(figure: HTMLElement, options: Options = {}): Result<Controller> {
  const read = readOptions(options, ['autoplay', 'loop'])
  if (!read.ok) return read
  return attach(figure, read.value)
}

/** Start a player with the palette shared by its connected views. */
export function attach(figure: HTMLElement, options: Internal = {}): Result<Controller> {
  if (
    typeof HTMLElement === 'undefined' ||
    !(figure instanceof HTMLElement) ||
    !figure.matches('figure.relay-figure')
  )
    return failure('E_INPUT', 'Expected a Relay figure.', 'Pass a Relay figure.')
  if (mounted.has(figure))
    return failure('E_LIFECYCLE', 'Already mounted.', 'Destroy the previous session first.')
  if ([options.loop, options.autoplay].some((v) => v !== undefined && typeof v !== 'boolean'))
    return failure('E_INPUT', 'Invalid playback policy.', 'Use a boolean for autoplay and loop.')
  const original = figure.querySelector<HTMLElement>(':scope > .relay-map')
  const preview = figure.querySelector<HTMLElement>(':scope > .relay-preview')
  const caption = figure.querySelector<HTMLElement>(':scope > figcaption')
  const scripts = figure.querySelectorAll(':scope > script[data-relay-scene]')
  if (
    !original ||
    !caption ||
    scripts.length > 1 ||
    figure.querySelectorAll(':scope > .relay-map').length !== 1 ||
    !isMarked(figure)
  )
    return malformed()
  const transcript = caption.querySelector('.relay-transcript')
  if (scripts.length ? !scripts[0].matches('script[type="application/json"]') || !transcript : preview || transcript)
    return malformed()
  const asStill = () => {
    mounted.add(figure)
    return success(staticMap(figure, !!scripts.length, options.checkpoint))
  }
  if (!scripts.length || !canPlay(figure)) return drawsAll(figure, original) ? asStill() : malformed()
  const decoded = decodeScene(scripts[0].textContent, figure.dataset.metrics)
  if (!decoded.ok) return decoded
  const { story } = decoded.value
  // Only a story that starts on its whole still has no line about the moment it shows.
  if (!story || !preview !== !!story.whole || !asksFor(figure, decoded.value)) return malformed()
  if (!drawsAll(figure, original, decoded.value)) return malformed()
  if (!canDraw(figure)) return asStill()
  const { palette } = options
  if (palette && decoded.value.palette) return malformed()
  const scene = palette ? { ...decoded.value, palette } : decoded.value
  return enhance(figure, original, caption, preview, scene, options)
}

function enhance(
  figure: HTMLElement,
  original: HTMLElement,
  caption: HTMLElement,
  preview: HTMLElement | null,
  scene: Diagram,
  options: Internal,
): Result<Controller> {
  const stage = document.createElement('div')
  stage.className = 'relay-stage'
  const map = original.cloneNode(false) as HTMLElement
  map.removeAttribute('data-fit')
  const buttons = document.createElement('div')
  buttons.className = 'relay-controls'
  stage.append(map, buttons)
  const details = document.createElement('details')
  details.className = 'relay-walkthrough'
  const summary = document.createElement('summary')
  summary.textContent = 'Read the walkthrough'
  const events = new AbortController()
  const { signal } = events
  const nodes = [...figure.childNodes]
  const active = painter(figure, stage, map, scene)
  let controller: Controller | undefined
  function restore() {
    if (signal.aborted) return
    events.abort()
    mounted.delete(figure)
    controller?.destroy()
    active.destroy()
    figure.replaceChildren(...nodes)
  }
  try {
    mounted.add(figure)
    original.replaceWith(stage)
    preview?.remove()
    caption.replaceWith(details)
    details.append(summary, caption)
    controller = controls(
      buttons,
      scene,
      (frame, mode) => {
        try {
          active.paint(frame, mode)
        } catch (cause) {
          if (!controller) throw cause
          restore()
          figure.dispatchEvent(
            new CustomEvent('relay-error', {
              bubbles: true,
              detail: failure(
                'E_RUNTIME',
                'Could not draw this frame.',
                'The original figure has been restored.',
                { cause },
              ),
            }),
          )
        }
      },
      options,
    )
    details.addEventListener(
      'toggle',
      () => {
        if (details.open) controller!.pause()
      },
      { signal },
    )
    // Preserve the actual static poster and transcript for print, even if paused in transit.
    const print = document.createElement('div')
    print.className = 'relay-print'
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) details.open = true
    motion.addEventListener(
      'change',
      () => {
        if (motion.matches) details.open = true
      },
      { signal },
    )
    const media = matchMedia('print')
    function showPoster() {
      if (print.isConnected) return
      print.replaceChildren(...(preview ? [preview] : []), original, caption.cloneNode(true))
      stage.before(print)
    }
    media.addEventListener('change', () => (media.matches ? showPoster() : print.remove()), { signal })
    window.addEventListener('beforeprint', showPoster, { signal })
    window.addEventListener('afterprint', () => print.remove(), { signal })
    if (media.matches) showPoster()
    return success({ ...controller, destroy: restore })
  } catch (cause) {
    restore()
    return failure(
      'E_RUNTIME',
      'Could not start this diagram.',
      'Read the static figure.',
      { cause },
    )
  }
}
