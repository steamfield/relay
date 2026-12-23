/** Keeps a reader's selection and playback across document updates. */
import { isPath } from '../payload/check.js'
import { failure, success, type Result } from '../contract.js'
import type { PreparedRoot, PreparedView } from '../publish/prepare.js'
import { readOptions } from '../render/options.js'
import { options, type CheckedOptions } from '../publish/options.js'
import { register, registerStill } from '../player/playable.js'
import { sequence } from '../player/sequence.js'
import { state } from '../player/state.js'
import { gantt } from '../player/gantt.js'
import { enhance, type Instance, type Current } from './bootstrap.js'
import type { Article, ArticleOptions, Pending } from './render.js'

export type ReaderOptions = Omit<ArticleOptions, 'signal'> & { worker?: () => Worker }
/** `theme` and `colors` last for one update. Without them it uses the ones the reader was mounted with. */
export type Update = Pick<ArticleOptions, 'colors' | 'theme'> & { blockIndex?: number; documentId?: string; path?: string }
export interface Reader {
  article(): Article | undefined
  current(index?: number): (Current & { root: PreparedRoot; view: PreparedView }) | undefined
  update(markdown: string, update?: Update): Promise<Result<Article>>
  cancelPending(): void
  destroy(): void
}
const readers = new WeakSet<HTMLElement>()
let serial = 0
const obsolete = () =>
  failure('E_CANCELLED', 'A newer operation replaced this render.', 'Use the current document.')
const closed = () => failure('E_LIFECYCLE', 'This reader has been destroyed.', 'Mount a new reader.')
const invalid = () =>
  failure('E_INPUT', 'Invalid reader settings.', 'Use a document ID, a view path and a supported theme.')

function execution(factory?: () => Worker) {
  let worker: Worker | undefined
  let operation = 0
  let cancel: (() => void) | undefined
  let visible: readonly number[] = []
  function stop() {
    operation++
    cancel?.()
    cancel = undefined
    worker?.terminate()
    worker = undefined
  }
  function run(
    markdown: string,
    opts: CheckedOptions,
    pending?: Omit<Pending, 'visible'>,
  ): Promise<Result<Article>> {
    if (cancel) stop()
    const token = ++operation
    visible = []
    return new Promise((resolve) => {
      const abort = new AbortController()
      cancel = () => {
        abort.abort()
        resolve(obsolete())
      }
      const done = (result: Result<Article>) => {
        if (token !== operation) return
        cancel = undefined
        if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null
        resolve(result)
      }
      const error = (cause: unknown) => {
        if (token !== operation) return
        done(
          failure(
            'E_RUNTIME',
            'Local diagram rendering failed.',
            'Retry the document or reload the reader.',
            { cause },
          ),
        )
        stop()
      }
      try {
        if (!factory) {
          import('./render.js')
            .then(({ render }) => {
              if (token !== operation) return obsolete()
              return render(
                markdown,
                { ...opts, signal: abort.signal },
                pending && { ...pending, visible: () => visible },
              )
            })
            .then(done, error)
          return
        }
        worker ??= factory()
        worker.onmessage = ({ data }) => {
          if (token !== operation || data?.operation !== token) return
          if (typeof data.html === 'string') pending?.outline(data.html)
          else if (data.ready) pending?.ready(data.ready.index, data.ready.root)
          else if (typeof data.result?.ok === 'boolean') done(data.result)
          else error(Error('Invalid reader response'))
        }
        worker.onerror = worker.onmessageerror = error
        worker.postMessage({ operation: token, markdown, options: opts, progressive: !!pending })
      } catch (cause) {
        error(cause)
      }
    })
  }
  return {
    run,
    stop,
    /** Compile what the reader can see before the rest of the article. */
    prefer(roots: readonly number[]) {
      visible = roots
      if (cancel) worker?.postMessage({ operation, visible: roots })
    },
    interrupt() {
      if (cancel) stop()
    },
  }
}

function identity(article: Article) {
  return article.roots.map((root) => {
    const first = root.views[0].fence.start
    const index = article.document.blocks.findIndex((b) => b.range.start === first)
    const source = article.document.markdown.slice(first, root.views.at(-1)!.fence.end)
    return { index, source, path: root.path }
  })
}

/** Match unchanged runs before considering a same-slot edit. Never pick among ambiguous duplicates. */
function matches(previous: Article | undefined, next: Article) {
  const old = previous ? identity(previous) : []
  const fresh = identity(next)
  const aligned = previous?.document.blocks.length === next.document.blocks.length
  const unique = (list: typeof old, source: string) => list.filter((r) => r.source === source).length === 1
  const used = new Set<number>()
  const result = fresh.map(({ index, source, path }) => {
    let prior = -1
    if (unique(old, source) && unique(fresh, source)) prior = old.findIndex((r) => r.source === source)
    else if (aligned) prior = old.findIndex((r) => r.index === index && r.source === source && r.path === path)
    if (prior >= 0) used.add(prior)
    return prior
  })
  return fresh.map(({ index, path }, i) => {
    // An unnamed run that moved can have another generated address, so its figure has to be built again.
    if (result[i] >= 0) return { prior: result[i], same: old[result[i]].path === path }
    const prior = aligned ? old.findIndex((r) => r.index === index && r.path === path) : -1
    return { prior: used.has(prior) ? -1 : prior, same: false }
  })
}

/** Points a saved view at the same place in a run whose root got another address. */
const readdressed = <T extends { path: string }>(saved: T, from: string, to: string): T => ({
  ...saved,
  path: to + saved.path.slice(from.length),
})

type Previous = { index: number; path: string; step?: string; diagram: HTMLElement }
// A stale preview can survive consecutive edits to one bounded fence. It is
// discarded as soon as another fence, its surrounding prose or document changes.
function editedSlot(previous: Article | undefined, next: Article) {
  if (!previous || previous.document.blocks.length !== next.document.blocks.length) return -1
  const before = previous.document
  const after = next.document
  const index = after.blocks.findIndex((b, i) => before.blocks[i].body !== b.body)
  if (index < 0) return before.markdown === after.markdown ? null : -1
  const old = before.blocks[index],
    block = after.blocks[index]
  if (
    !block.closed ||
    !old.closed ||
    block.marker !== old.marker ||
    before.markdown.slice(0, old.range.start) !== after.markdown.slice(0, block.range.start) ||
    before.markdown.slice(old.range.end) !== after.markdown.slice(block.range.end)
  )
    return -1
  return index
}
export function mountReader(container: HTMLElement, input: ReaderOptions = {}): Result<Reader> {
  if (typeof HTMLElement === 'undefined' || !(container instanceof HTMLElement)) return invalid()
  if (readers.has(container))
    return failure('E_LIFECYCLE', 'A reader already owns this element.', 'Destroy it before mounting again.')
  const read = readOptions(input, ['instanceId', 'theme', 'plain', 'colors', 'width', 'worker'])
  if (!read.ok) return read
  const { worker, ...settings } = read.value
  if (worker !== undefined && typeof worker !== 'function') return invalid()
  settings.instanceId ??= 'reader-' + ++serial
  const checked = options(settings, true)
  if (!checked.ok) return checked
  const opts = checked.value
  register('sequence', sequence)
  register('state', state)
  registerStill('gantt', gantt)
  readers.add(container)
  const compiler = execution(worker)
  let article: Article | undefined, documentId: string | undefined, look: string | undefined
  let instances: Instance[] = []
  let stale: Previous | undefined
  let active = 0,
    generation = 0,
    dead = false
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
  function ready(index: number, root: PreparedRoot) {
    const slot = container.querySelector('[data-relay-pending="' + index + '"]')
    if (!slot) return
    const element = document.createElement('div')
    element.dataset.relayBlock = String(index)
    element.innerHTML = root.html
    const result = enhance(element, {}, () => changed(element))
    // The finished article reports a figure that cannot start.
    if (!result.ok) return
    watcher?.unobserve(slot)
    seen.delete(index)
    slot.replaceWith(element)
    early.set(root.id, result.value)
    container.dispatchEvent(new Event('relay-progress', { bubbles: true }))
  }
  function changed(element: HTMLElement) {
    const index = instances.findIndex((item) => item.element === element)
    if (index < 0) {
      used = element
      return
    }
    active = index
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
    id: string,
    style: string,
    path?: string,
    blockIndex?: number,
  ): Result<Article> {
    const previous = documentId === id ? article : undefined
    const map = matches(previous, next)
    const edited = editedSlot(previous, next) ?? stale?.index ?? -1
    const priorStale = edited === stale?.index ? stale : undefined
    const template = document.createElement('div')
    template.innerHTML = next.html
    const slots = [...template.querySelectorAll<HTMLElement>('[data-relay-block]')]
    if (blockIndex !== undefined) {
      const block = next.document.blocks[blockIndex]
      if (!block) return failure('E_CONFLICT', 'The selected block is missing.', 'Reopen the current source.')
      const target = next.roots.flatMap((r) => r.views).find((v) => v.fence.start === block.range.start)
      path = target?.scene.path
    }
    const destinations = next.roots.map((root) =>
      root.views.some(
        (v) =>
          v.scene.path === path &&
          (blockIndex === undefined || v.fence.start === next.document.blocks[blockIndex].range.start),
      ),
    )
    const requested = destinations.filter(Boolean).length === 1 ? destinations.indexOf(true) : -1
    const keep = new Set<Instance>()
    const mounted: Instance[] = []
    const focused = document.activeElement
    for (const [i, element] of slots.entries()) {
      const started = early.get(next.roots[i].id)
      if (started) {
        keep.add(started)
        mounted.push(started)
        continue
      }
      const { prior, same } = map[i]
      const before = instances[prior]
      const repaired =
        priorStale && next.roots[i].views[0].fence.start === next.document.blocks[edited].range.start
      const shown = before && previous && readdressed(before.current(), previous.roots[prior].path, next.roots[i].path)
      const saved = shown ?? (repaired ? priorStale : undefined)
      if (before && same && look === style && (requested !== i || path === saved?.path)) {
        keep.add(before)
        mounted.push(before)
        continue
      }
      const start = requested === i ? path : saved?.path
      const result = enhance(
        element,
        { path: start || undefined, step: start === saved?.path ? saved?.step : undefined },
        () => changed(element),
        before && same && start === saved?.path ? before.position() : undefined,
      )
      if (!result.ok) {
        for (const item of mounted) if (!keep.has(item)) item.destroy()
        return result
      }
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
          for (const node of diagram.querySelectorAll('button,script')) node.remove()
          for (const node of diagram.querySelectorAll('[id]')) node.removeAttribute('id')
          diagram.inert = true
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
    for (const item of instances) if (!keep.has(item)) item.destroy()
    for (const [i, item] of mounted.entries())
      if (keep.has(item)) {
        item.element.dataset.relayBlock = String(i)
        slots[i].replaceWith(item.element)
      }
    instances = mounted
    active = requested >= 0 ? requested : priorActive >= 0 ? priorActive : 0
    article = next
    documentId = id
    look = style
    container.replaceChildren(...template.childNodes)
    for (const [el, left, top] of scrolled) el.scrollTo({ left, top, behavior: 'instant' })
    watcher?.disconnect()
    early.clear()
    seen.clear()
    used = undefined
    if (focused instanceof HTMLElement && container.contains(focused)) focused.focus({ preventScroll: true })
    notify()
    return success(next)
  }
  async function update(markdown: string, update: Update = {}): Promise<Result<Article>> {
    if (dead) return closed()
    const token = ++generation
    const args = readOptions(update, ['documentId', 'path', 'theme', 'colors', 'blockIndex'])
    if (!args.ok) {
      compiler.stop()
      return args
    }
    const { documentId: id = 'default', theme = opts.theme, colors, path, blockIndex } = args.value
    if (
      typeof markdown !== 'string' ||
      (theme !== undefined && !['auto', 'light', 'dark'].includes(theme)) ||
      typeof id !== 'string' ||
      !id ||
      (blockIndex !== undefined && (!Number.isSafeInteger(blockIndex) || blockIndex < 0)) ||
      (path !== undefined && !isPath(path))
    ) {
      compiler.stop()
      return invalid()
    }
    const chosen = colors === undefined ? success(opts) : options({ colors }, true)
    if (!chosen.ok) {
      compiler.stop()
      return chosen
    }
    const { palette, swatches, warnings } = chosen.value
    if (!article) clear()
    // A requested destination opens once, in the finished article.
    const direct = path !== undefined || blockIndex !== undefined
    const live = () => token === generation
    const result = await compiler.run(
      markdown,
      { ...opts, theme, palette, swatches, warnings },
      article
        ? undefined
        : {
            outline: (html) => live() && outline(html),
            ready: (index, root) => live() && !direct && ready(index, root),
          },
    )
    if (!live()) return obsolete()
    const replaced = result.ok ? replace(result.value, id, JSON.stringify([theme, palette, swatches]), path, blockIndex) : result
    if (!replaced.ok && !article) clear()
    return replaced
  }
  return success({
    article: () => article,
    current,
    update,
    cancelPending() {
      if (dead) return
      generation++
      compiler.interrupt()
      if (!article) clear()
    },
    destroy() {
      if (dead) return
      dead = true
      generation++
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
