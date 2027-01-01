/** Keeps a reader's selection and playback across document updates. */
import { isPath } from '../payload/check.js'
import { failure, success, type Result } from '../contract.js'
import type { PreparedRoot, PreparedView } from '../publish/prepare.js'
import { drawingOptions } from '../theme/read.js'
import { options, type CheckedOptions } from '../publish/options.js'
import { canDraw, loadPlayers, register, registerStill, sessions } from '../player/playable.js'
import { sequence } from '../player/sequence.js'
import { state } from '../player/state.js'
import { gantt } from '../player/gantt.js'
import { execution, obsolete } from './execution.js'
import { enhance, type Instance, type Current } from './bootstrap.js'
import { matches, editedSlot } from './matches.js'
import { relink } from './relink.js'
import { holdPlanned, refreshPlanned } from './planned.js'
import { copyPlace, focusOn } from './place.js'
import type { Article, ArticleOptions } from './render.js'

export type ReaderOptions = Omit<ArticleOptions, 'signal'> & { worker?: () => Worker }
/** `mode`, `theme` and `colors` last for one update. Without them it uses the ones the reader was mounted with. */
export type Update = Pick<ArticleOptions, 'theme' | 'colors' | 'mode'> & { blockIndex?: number; documentId?: string; path?: string; step?: string }
export interface Reader {
  article(): Article | undefined
  current(index?: number): (Current & { root: PreparedRoot; view: PreparedView }) | undefined
  update(markdown: string, update?: Update): Promise<Result<Article>>
  cancelPending(): void
  destroy(): void
}
const readers = new WeakSet<HTMLElement>()
let serial = 0
const closed = () => failure('E_LIFECYCLE', 'This reader has been destroyed.', 'Mount a new reader.')
const invalid = () =>
  failure('E_INPUT', 'Invalid reader settings.', 'Use a document ID, a view path and a supported mode.')

/** Points a saved view at the same place in a run whose root got another address. */
const readdressed = <T extends { path: string }>(saved: T, from: string, to: string): T => ({
  ...saved,
  path: to + saved.path.slice(from.length),
})

type Previous = { index: number; path: string; step?: string; diagram: HTMLElement }

/** Mounts an article reader and keeps its place across revisions of the same document. */
export function mountReader(container: HTMLElement, input: ReaderOptions = {}): Result<Reader> {
  if (typeof HTMLElement === 'undefined' || !(container instanceof HTMLElement)) return invalid()
  if (readers.has(container))
    return failure('E_LIFECYCLE', 'A reader already owns this element.', 'Destroy it before mounting again.')
  const read = drawingOptions(input, ['instanceId', 'mode', 'plain', 'theme', 'colors', 'width', 'worker'])
  if (!read.ok) return read
  const { worker, ...settings } = read.value
  if (worker !== undefined && typeof worker !== 'function') return invalid()
  settings.instanceId ??= 'reader-' + ++serial
  const checked = options(settings, true)
  if (!checked.ok) return checked
  const opts = checked.value
  register('sequence', sequence)
  register('state', state)
  registerStill('gantt', gantt(sessions))
  readers.add(container)
  const compiler = execution(worker)
  let article: Article | undefined, documentId: string | undefined, previousStyle: string | undefined
  let instances: Instance[] = []
  let stale: Previous | undefined
  let active = 0,
    generation = 0,
    dead = false
  let cancelLoad: (() => void) | undefined
  function supersede() {
    cancelLoad?.()
    cancelLoad = undefined
    return ++generation
  }
  // A first render fills its placeholders one root at a time. These players carry over to the
  // finished article, so a reader never loses a diagram they have already started using.
  const early = new Map<string, Instance>()
  const seen = new Set<number>()
  let watcher: IntersectionObserver | undefined
  let used: HTMLElement | undefined
  function clear() {
    watcher?.disconnect()
    for (const item of early.values()) item.destroy()
    early.clear()
    seen.clear()
    used = undefined
    container.replaceChildren()
  }
  function outline(html: string) {
    clear()
    container.innerHTML = html
    watcher = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const index = Number((target as HTMLElement).dataset.relayPending)
        if (isIntersecting) seen.add(index)
        else seen.delete(index)
      }
      compiler.prefer([...seen].sort((a, b) => a - b))
    })
    for (const slot of container.querySelectorAll('[data-relay-pending]')) watcher.observe(slot)
  }
  function ready(index: number, root: PreparedRoot, live: () => boolean) {
    const element = document.createElement('div')
    element.dataset.relayBlock = String(index)
    element.innerHTML = root.html
    const place = () => live() && fill(index, root, element)
    // A print arrives once. After that, and without a theme, a root is filled in as it comes.
    if ([...element.querySelectorAll('figure')].every(canDraw)) place()
    else loadPlayers(element).then(place)
  }
  function fill(index: number, root: PreparedRoot, element: HTMLElement) {
    const slot = container.querySelector('[data-relay-pending="' + index + '"]')
    if (!slot) return
    holdPlanned(element)
    const result = enhance(element, {}, (used) => changed(element, used))
    // The finished article reports a figure that cannot start.
    if (!result.ok) return
    watcher?.unobserve(slot)
    seen.delete(index)
    slot.replaceWith(element)
    early.set(root.id, result.value)
    container.dispatchEvent(new Event('relay-progress', { bubbles: true }))
  }
  function changed(element: HTMLElement, byReader: boolean) {
    const index = instances.findIndex((item) => item.element === element)
    if (index < 0) {
      if (byReader) used = element
      return
    }
    if (byReader) active = index
    else if (active !== index) return
    notify()
  }
  function current(index = active) {
    if (dead || !Number.isSafeInteger(index)) return
    const root = article?.roots[index]
    const selected = instances[index]?.current()
    if (!root || !selected) return
    const view = root.views.find((v) => v.scene.path === selected.path) ?? root.views[0]
    return { ...selected, root, view, path: view.scene.path }
  }
  function notify() {
    container.dispatchEvent(new Event('relay-change', { bubbles: true }))
  }
  function replace(
    next: Article,
    template: HTMLElement,
    id: string,
    style: string,
    { path, blockIndex, step }: Update,
  ): Result<Article> {
    const previous = documentId === id ? article : undefined
    const map = matches(previous, next)
    const edited = editedSlot(previous, next) ?? stale?.index ?? -1
    const priorStale = edited === stale?.index ? stale : undefined
    const slots = [...template.querySelectorAll<HTMLElement>('[data-relay-block]')]
    if (blockIndex !== undefined) {
      const block = next.document.blocks[blockIndex]
      if (!block) return failure('E_CONFLICT', 'The selected block is missing.', 'Reopen the current source.')
      const inFence = next.roots.flatMap((r) => r.views).filter((v) => v.fence.start === block.range.start)
      path = (inFence.find((v) => v.scene.path === path) ?? inFence[0])?.scene.path
    }
    const destinations = next.roots.map((root) =>
      root.views.some(
        (v) =>
          v.scene.path === path &&
          (blockIndex === undefined || v.fence.start === next.document.blocks[blockIndex].range.start),
      ),
    )
    // A step without a view is one of the diagram in use.
    const stepOnly = step !== undefined && path === undefined && blockIndex === undefined
    const requested = stepOnly
      ? Math.max(0, map.findIndex(({ prior }) => prior === active))
      : destinations.filter(Boolean).length === 1 ? destinations.indexOf(true) : -1
    const keep = new Set<Instance>()
    const mounted: Instance[] = []
    let focused = document.activeElement
    for (const [i, element] of slots.entries()) {
      holdPlanned(element)
      const root = next.roots[i]
      const { prior, sameSource, reusable } = map[i]
      const started = early.get(root.id)
      const before = started ?? instances[prior]
      const repaired = priorStale && root.views[0].fence.start === next.document.blocks[edited].range.start
      const saved = before
        ? readdressed(before.current(), previous?.roots[prior]?.path ?? root.path, root.path)
        : repaired ? priorStale : undefined
      const start = requested === i && !stepOnly ? path : saved?.path
      // A requested step is a new place, even in the view that's open.
      const chosen = requested === i ? step : undefined
      const sameView = start === saved?.path && chosen === undefined
      // The first pass has no links. Only the finished article knows which targets were drawn.
      const keepDrawing = started ? !root.ties : reusable && previousStyle === style
      if (before && sameView && keepDrawing) {
        keep.add(before)
        focused = refreshPlanned(before.element, element, focused)
        mounted.push(before)
        continue
      }
      const copy = before && sameView && (sameSource || started)
      const result = enhance(
        element,
        { path: start || undefined, step: chosen ?? (sameView ? saved?.step : undefined) },
        (used) => changed(element, used),
        copy ? before.position() : undefined,
      )
      if (!result.ok) {
        for (const item of mounted) if (!keep.has(item)) item.destroy()
        return result
      }
      if (copy) focused = copyPlace(before.element, element, focused)
      if (started && used === started.element) used = element
      mounted.push(result.value)
    }
    stale = undefined
    const notice = template.querySelector<HTMLElement>('[data-relay-error="' + edited + '"]')
    if (previous && notice && next.document.blocks[edited]?.disposition === 'error') {
      const before = previous.roots.findIndex(
        (r) => r.views[0].fence.start === previous.document.blocks[edited].range.start,
      )
      const last = instances[before]
      if (last && !keep.has(last)) {
        const { player, path, step, element } = last.current()
        player?.pause()
        const figure = element.querySelector<HTMLElement>('figure:not([data-relay-away])')
        const diagram = figure?.querySelector<HTMLElement>('.relay-map')?.cloneNode(true) as
          | HTMLElement
          | undefined
        if (diagram) {
          for (const node of diagram.querySelectorAll('button,script,.relay-row,.relay-tag,.relay-under')) node.remove()
          for (const node of diagram.querySelectorAll('[data-lifted]')) node.removeAttribute('data-lifted')
          for (const node of diagram.querySelectorAll('[id]')) node.removeAttribute('id')
          // The figure has the font and the frames of a theme for everything in it.
          for (const name of figure!.style) diagram.style.setProperty(name, figure!.style.getPropertyValue(name))
          diagram.inert = true
          // Nothing can clear a selection here, so the whole picture is at full strength.
          delete diagram.dataset.tracing
          delete diagram.dataset.follow
          stale = { index: edited, path, step, diagram }
        }
      } else stale = priorStale
      if (stale) {
        const wrapper = document.createElement('div')
        wrapper.className = 'relay-stale'
        wrapper.innerHTML = '<strong>Previous version · Fix the source to update</strong>'
        wrapper.append(stale.diagram)
        notice.prepend(wrapper)
      }
    }
    const priorActive = used
      ? mounted.findIndex((item) => item.element === used)
      : map.findIndex((m) => m.prior === active)
    // Moving an element resets its scroll offset.
    const scrolled = [...keep].flatMap((item) =>
      [...item.element.querySelectorAll('.relay-map')].map((el) => [el, el.scrollLeft, el.scrollTop] as const),
    )
    for (const item of [...instances, ...early.values()]) if (!keep.has(item)) item.destroy()
    for (const [i, item] of mounted.entries())
      if (keep.has(item)) {
        item.element.dataset.relayBlock = String(i)
        slots[i].replaceWith(item.element)
      }
    instances = mounted
    active = requested >= 0 ? requested : priorActive >= 0 ? priorActive : 0
    article = next
    documentId = id
    previousStyle = style
    container.replaceChildren(...template.childNodes)
    relink(container)
    for (const [el, left, top] of scrolled) el.scrollTo({ left, top, behavior: 'instant' })
    watcher?.disconnect()
    early.clear()
    seen.clear()
    used = undefined
    if (focused instanceof HTMLElement && container.contains(focused)) focusOn(focused)
    notify()
    return success(next)
  }
  async function update(markdown: string, update: Update = {}): Promise<Result<Article>> {
    if (dead) return closed()
    const token = supersede()
    const args = drawingOptions(update, ['documentId', 'path', 'mode', 'theme', 'colors', 'blockIndex', 'step'])
    const refused = <T,>(result: T) => {
      compiler.stop()
      if (!article) clear()
      return result
    }
    if (!args.ok) return refused(args)
    const { documentId: id = 'default', mode = opts.mode, theme, colors, path, blockIndex, step } = args.value
    if (
      typeof markdown !== 'string' ||
      (mode !== undefined && !['auto', 'light', 'dark'].includes(mode)) ||
      typeof id !== 'string' ||
      !id ||
      (blockIndex !== undefined && (!Number.isSafeInteger(blockIndex) || blockIndex < 0)) ||
      (path !== undefined && !isPath(path)) ||
      (step !== undefined && typeof step !== 'string')
    ) return refused(invalid())
    const chosen = theme === undefined && colors === undefined
      ? success(opts)
      : options({
          theme: theme === undefined ? settings.theme : theme,
          colors: colors === undefined ? settings.colors : colors,
        }, true)
    if (!chosen.ok) return refused(chosen)
    const { look, palette, swatches, warnings } = chosen.value
    if (!article) clear()
    // A requested destination opens once, in the finished article.
    const direct = path !== undefined || blockIndex !== undefined
    const live = () => token === generation
    const result = await compiler.run(
      markdown,
      { ...opts, mode, look, palette, swatches, warnings },
      article
        ? undefined
        : {
            outline: (html) => live() && outline(html),
            ready: (index, root) => live() && !direct && ready(index, root, live),
          },
    )
    const template = document.createElement('div')
    if (live() && result.ok) {
      template.innerHTML = result.value.html
      // A print that doesn't load leaves its figures as stills, and each one says so when it's asked to play.
      const cancelled = new Promise<void>((resolve) => { cancelLoad = resolve })
      await Promise.race([loadPlayers(template), cancelled])
      if (live()) cancelLoad = undefined
    }
    if (!live()) return obsolete()
    const style = JSON.stringify([mode, look, palette, swatches])
    const replaced = result.ok ? replace(result.value, template, id, style, { path, blockIndex, step }) : result
    if (!replaced.ok && !article) clear()
    return replaced
  }
  return success({
    article: () => article,
    current,
    update,
    cancelPending() {
      if (dead) return
      supersede()
      compiler.interrupt()
      if (!article) clear()
    },
    destroy() {
      if (dead) return
      dead = true
      supersede()
      compiler.stop()
      for (const item of instances) item.destroy()
      instances = []
      article = undefined
      stale = undefined
      clear()
      readers.delete(container)
    },
  })
}
