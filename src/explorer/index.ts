/** Mounts connected figures and keeps each view's playback and navigation history. */
import { isPath } from '../payload/check.js'
import { failure, success, type Result } from '../contract.js'
import { attach } from '../player/index.js'
import { sessions } from '../player/playable.js'
import { reducedCheckpoint } from '../player/controls.js'
import { isFull, showFull } from '../player/scope.js'
import type { Options, Checkpoint, Controller } from '../player/types.js'
import { readOptions } from '../read-options.js'
import { join, lastId, parentOf } from '../paths.js'
import { resolve, targets, visibleSvg, type Section, type View } from './targets.js'
import { navigation } from './navigation.js'

type ExplorerOptions = Options & { path?: string }
type Visit = { view: View; trigger?: string }
type Position = { left: number; top: number; width: number; full: boolean; trace?: string; hop?: string }
/** Everything a rebuilt copy of the same hierarchy needs to continue this visit. */
export type History = {
  path: string
  trail: { path: string; trigger?: string }[]
  checkpoints: Map<string, Checkpoint>
  positions: Map<string, Position>
}
export interface Explorer {
  destroy(): void
  current(): string
  /**
   * Show a view without moving keyboard focus or scrolling, for a host that drives the diagram itself. A view
   * that can't be drawn gives its diagnostics, and the root is static again.
   */
  open(path: string): Result<void>
  player(): Controller | undefined
}
export type Session = Explorer & { history(): History }

/** Enhance one published hierarchy. Failure leaves every static view in source order. */
export function mountExplorer(root: HTMLElement, options: ExplorerOptions = {}): Result<Explorer> {
  return attachExplorer(root, options)
}

/** Reader entry. A history is only valid for figures compiled from identical source. */
export function attachExplorer(
  root: HTMLElement,
  options: ExplorerOptions,
  history?: History,
): Result<Session> {
  if (
    typeof HTMLElement === 'undefined' ||
    !(root instanceof HTMLElement) ||
    !root.hasAttribute('data-relay-root')
  )
    return failure(
      'E_INPUT',
      'Expected a connected diagram root.',
      'Pass a Relay section.',
    )
  if (sessions.has(root))
    return failure('E_LIFECYCLE', 'Already mounted.', 'Destroy the previous session first.')
  const read = readOptions(options, ['autoplay', 'loop', 'path'])
  if (!read.ok) return read
  const { autoplay = false, loop = false, path } = read.value
  if (
    typeof autoplay !== 'boolean' ||
    typeof loop !== 'boolean' ||
    (path !== undefined && !isPath(path))
  )
    return failure(
      'E_INPUT',
      'Invalid explorer options.',
      'Use boolean autoplay and loop and a dot-separated view path.',
    )
  const found = resolve(root)
  if (!found.ok) return found
  return connect(root, found.value, { autoplay, loop, path }, history)
}

function connect(
  root: HTMLElement,
  { views, palette }: Section,
  options: ExplorerOptions,
  history?: History,
): Result<Session> {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const trail: Visit[] = []
  const checkpoints = new Map(history?.checkpoints)
  const positions = new Map(history?.positions)
  const requested = history?.path ?? options.path
  let view = views.values().next().value!
  if (requested) {
    for (const candidate of views.values()) {
      if (
        (candidate.path === requested || requested.startsWith(`${candidate.path}.`)) &&
        candidate.path.length >= view.path.length
      )
        view = candidate
    }
  }
  // A retained path opens as a fresh visit. Its ancestry still provides a way out on phones.
  if (history) trail.push(...history.trail.map(({ path, trigger }) => ({ view: views.get(path)!, trigger })))
  else {
    for (let path = parentOf(view.path); path; path = parentOf(path))
      trail.unshift({ view: views.get(path)! })
  }
  let player: Controller | undefined
  let buttons: ReturnType<typeof targets> | undefined
  let map: HTMLElement
  let cancel: (() => void) | undefined
  let location = ''
  let dead = false
  let failed: Result<never> | undefined
  let camera: typeof import('./camera.js') | undefined
  const nav = navigation(
    root,
    views,
    (path) => visit(path),
    () => back(),
  )
  const observer = new ResizeObserver(() => {
    if (root.clientWidth !== width) finish()
    width = root.clientWidth
  })
  let width = root.clientWidth

  const gone = () =>
    failed ?? failure('E_LIFECYCLE', 'Session ended.', 'Use the current session.')
  function finish() {
    cancel?.()
    cancel = undefined
    if (!dead) nav.announce(location)
  }
  function settle() {
    if (!motion.matches) return
    finish()
    for (const [path, point] of checkpoints) {
      const story = views.get(path)!.story
      if (story) checkpoints.set(path, reducedCheckpoint(story, point))
    }
  }
  function used(event: Event) {
    if (cancel && (event.target as Element).closest('.relay-controls,.relay-scope,.relay-enter')) finish()
  }
  function detach() {
    cancel?.()
    cancel = undefined
    buttons?.destroy()
    buttons = undefined
    player?.destroy()
    player = undefined
  }
  function destroy() {
    if (dead) return
    dead = true
    detach()
    observer.disconnect()
    motion.removeEventListener('change', settle)
    root.removeEventListener('relay-error', destroy)
    for (const type of ['click', 'input', 'focusin']) root.removeEventListener(type, used, true)
    nav.destroy()
    delete root.dataset.relayActive
    delete root.dataset.relayPath
    for (const item of views.values()) {
      delete item.figure.dataset.relayAway
    }
    checkpoints.clear()
    positions.clear()
    trail.length = 0
    sessions.delete(root)
  }
  function back(index = trail.length - 1, quiet = false) {
    if (dead || index < 0) return
    const { view, trigger } = trail.splice(index)[0]
    switchTo(view, trigger ?? null, quiet)
  }
  function visit(path: string, trigger?: string, quiet = false) {
    const next = views.get(path)
    if (dead || !next) return
    if (view === next) {
      if (quiet) return
      nav.update(view, trail.at(-1)?.view)
      nav.toggle.focus({ preventScroll: true })
      return
    }
    if (view.path.startsWith(`${path}.`)) {
      const index = trail.findLastIndex((item) => item.view === next)
      if (index >= 0) return back(index, quiet)
      while (trail.at(-1)?.view.path.startsWith(`${path}.`)) trail.pop()
    } else if (trigger || !cancel) trail.push({ view, trigger })
    switchTo(next, undefined, quiet)
  }
  function save() {
    if (view.story) player?.pause()
    if (player && view.story) checkpoints.set(view.path, player.snapshot())
    positions.set(view.path, {
      left: map.scrollLeft,
      top: map.scrollTop,
      width: map.clientWidth,
      full: isFull(view.figure, positions.get(view.path)?.full),
      trace: map.dataset.trace,
      hop: map.dataset.hop,
    })
  }
  function moveFocus(returnTo?: string | null) {
    const trigger = returnTo === null ? nav.toggle : returnTo ? buttons?.buttons.get(returnTo) : null
    const focus = trigger && !trigger.hidden ? trigger : nav.heading
    focus.focus({ preventScroll: true })
    // Hosts reserve room for a sticky bar with scroll padding.
    const covered = parseFloat(getComputedStyle(root.ownerDocument.documentElement).scrollPaddingTop) || 0
    if (root.getBoundingClientRect().top < covered && focus === nav.heading)
      root.scrollIntoView({ block: 'start', behavior: 'instant' })
    if (focus !== nav.heading)
      focus.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
  function switchTo(next: View, returnTo?: string | null, quiet = false) {
    const from = view
    const inward = parentOf(next.path) === from.path
    const outward = parentOf(from.path) === next.path
    cancel?.()
    cancel = undefined
    save()
    // A view that opens before the camera has arrived changes at once, and so does every one after a failed download.
    const moving = motion.matches ? undefined : camera
    const still = (id: string | undefined) =>
      inward || outward ? moving?.capture(root, map, visibleSvg(map), id) : undefined
    const before = still(inward ? lastId(next.path) : undefined)
    detach()
    view = next
    const mounted = show(false)
    if (!mounted.ok) {
      failed = mounted
      destroy()
      root.dispatchEvent(new CustomEvent('relay-error', { detail: mounted.diagnostics }))
      return
    }
    if (!quiet) moveFocus(returnTo)
    if (moving) {
      const after = still(outward ? lastId(from.path) : undefined)
      cancel = moving.transition(root, view.figure, before, after, outward, finish)
    } else finish()
    root.dispatchEvent(new CustomEvent('relay-view', { bubbles: true, detail: { path: view.path } }))
  }
  function show(initial: boolean) {
    const { path, figure } = view
    const open = (id: string) => visit(join(path, id), id)
    root.dataset.relayPath = path
    for (const other of views.values()) other.figure.toggleAttribute('data-relay-away', other !== view)
    location = nav.update(view, trail.at(-1)?.view)
    const mounted = attach(figure, {
      autoplay: initial && options.autoplay,
      loop: options.loop,
      palette,
      checkpoint: checkpoints.get(path),
      open,
    })
    if (!mounted.ok) return mounted
    player = mounted.value
    map = figure.querySelector<HTMLElement>('.relay-map')!
    const position = positions.get(path)
    if (position?.full) showFull(figure)
    // Following connections loads after this, and takes up the part that was selected.
    if (position?.trace) map.dataset.trace = position.trace
    if (position?.hop) map.dataset.hop = position.hop
    buttons = targets(map, view, views, open)
    if (position?.width === map.clientWidth) map.scrollTo(position.left, position.top)
    return success(undefined)
  }
  root.dataset.relayActive = ''
  try {
    const mounted = show(true)
    if (!mounted.ok) {
      destroy()
      return mounted
    }
    observer.observe(root)
    motion.addEventListener('change', settle)
    root.addEventListener('relay-error', destroy)
    for (const type of ['click', 'input', 'focusin']) root.addEventListener(type, used, true)
    const session: Session = {
      destroy,
      current: () => view.path,
      open(path: string) {
        if (dead) return gone()
        if (!views.has(path))
          return failure('E_REFERENCE', 'Unknown view.', 'Choose a path from this diagram.')
        visit(path, parentOf(path) === view.path ? lastId(path) : undefined, true)
        // A view that can't be drawn takes the whole explorer down.
        return dead ? gone() : success(undefined)
      },
      player: () => player,
      history() {
        save()
        return {
          path: view.path,
          trail: trail.map(({ view, trigger }) => ({ path: view.path, trigger })),
          checkpoints: new Map(checkpoints),
          positions: new Map(positions),
        }
      },
    }
    sessions.set(root, session)
    // Files of their own, because the first download has no room for them. Without them only the links to hidden
    // views and the animation between views are lost.
    import('./address.js').then((address) => address.listen(sessions), () => {})
    import('./camera.js').then((loaded) => { camera = loaded }, () => {})
    return success(session)
  } catch (cause) {
    destroy()
    return failure('E_PAYLOAD', 'Could not open this diagram.', 'Rebuild the article.', {
      cause,
    })
  }
}
