/** Draws and plays Relay's diagrams inside VS Code's own Markdown preview. */
import { renderMarkdown } from '@steamfield/relay/reader'
import { loadPlayers } from '@steamfield/relay/bootstrap'
import { enhance } from '../../../dist/reader/bootstrap.js'
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import './markdown-page.css'

/**
 * One fence of the page. `html` and `live` are missing until it's drawn. `step` is the one the reader last
 * asked for by itself. `stale` marks the drawing of an earlier text.
 * @typedef {{ holder: HTMLElement, text: string, html?: string, live?: object, scroll?: number[][], step?: string, stale?: boolean }} Item
 */

/** @type {Item[]} In the order of the page. */
let shown = []
let drawnKey
let work = new AbortController()

const maps = (item) => [...item.live.element.querySelectorAll('.relay-map')]
const details = (item) => [...item.live.element.querySelectorAll('details')]

/** Writes a drawing into its fence. Place every drawing before starting one: a plan looks for the parts it links to. */
function place(item) {
  const article = document.createRange().createContextualFragment(item.html).firstElementChild
  // VS Code jumps to the source on a double click, which is also two quick presses of Next.
  article.addEventListener('dblclick', (event) => {
    if (event.target.closest('a, button, input, summary')) event.stopPropagation()
  })
  article.addEventListener('click', () => (item.step = undefined), true)
  article.addEventListener('relay-select', ({ detail }) => (item.step = detail.step))
  item.holder.replaceChildren(article)
  item.live = { element: article }
}

/** Makes a placed drawing play and open, from where a reader was. */
function start(item, selection, position) {
  const { element } = item.live
  const block = element.querySelector('[data-relay-block]')
  if (!block) return
  const result = enhance(block, selection, () => {}, position)
  if (result.ok) item.live = { ...result.value, element }
  else console.error('Relay could not play a diagram', result.diagnostics[0])
}

/**
 * VS Code took the drawing apart to compare the page with the new one. Puts a fresh copy in its place.
 * @returns What starts the copy as the reader left the old one.
 */
function rebuild(item) {
  const { live, scroll, step } = item
  const playing = [...live.element.querySelectorAll('.relay-controls button')].some(
    (button) => button.textContent.trim() === 'Pause',
  )
  const open = details(item).map((section) => section.open)
  const position = live.position?.()
  live.destroy?.()
  place(item)
  item.live.element.inert = !!item.stale
  return () => {
    start(item, {}, position)
    details(item).forEach((section, index) => (section.open = open[index] ?? section.open))
    scroll?.forEach(([left, top], index) => maps(item)[index]?.scrollTo(left, top))
    if (!playing) return
    // A step on its own stops at its end, so it's shown finished instead of playing into the next one.
    const player = item.live.current?.().player
    if (step) player?.select(step)
    else player?.play()
  }
}

/** Finds the drawing of each fence on the new page. An edited fence shows its old one until the new one is ready. */
function settle() {
  const before = shown
  const holders = [...document.querySelectorAll('[data-relay-fence]')]
  const unused = new Set(before)
  const take = (item) => {
    unused.delete(item)
    return item
  }
  shown = holders.map((holder) => {
    const text = holder.dataset.relayFence
    return Object.assign(take(before.find((item) => unused.has(item) && item.text === text)) ?? {}, { holder, text })
  })
  if (holders.length === before.length)
    shown = shown.map(({ holder, text, ...item }, index) =>
      !item.live && unused.has(before[index])
        ? Object.assign(take(before[index]), { holder, text, stale: true })
        : shown[index],
    )
  for (const { live } of unused) live?.destroy?.()
  shown
    .filter(({ live, holder }) => live && live.element.parentElement !== holder)
    .map(rebuild)
    .forEach((start) => start())
}

const theme = () => (/^vscode-(high-contrast-)?light$/.test(document.body.dataset.vscodeThemeKind) ? 'light' : 'dark')

async function render({ text, width, colors }, signal) {
  const options = { instanceId: 'relay-preview', plain: 'warn', theme: theme(), width, signal }
  const result = await renderMarkdown(text, { ...options, colors })
  // The side preview explains a color that can't be used. The document can still be drawn in Relay's.
  if (!result.ok && result.diagnostics[0].location?.startsWith('colors')) return renderMarkdown(text, options)
  return result
}

/**
 * Reads the finished page. Relay makes a diagram's IDs from the text of the whole document, so any edit would make
 * every drawing look new. Here they come from its place among the diagrams.
 */
function pageOf({ html, roots }) {
  // An ID ends in an offset, so an early one can be the start of a later one.
  for (const [index, { id }] of [...roots.entries()].reverse()) html = html.replaceAll(id, 'relay-preview-' + index)
  return new DOMParser().parseFromString(html, 'text/html').querySelector('article')
}

/** The drawing and the notices of one fence. The later fences of connected diagrams can have neither. */
function articleOf(page, { document: { blocks }, roots }, line) {
  const block = blocks.findIndex(({ range }) => range.line === line)
  const root = roots.findIndex(({ views }) => views[0].fence.line === line)
  const article = document.importNode(page, false)
  article.dataset.relayHistory = 'off'
  for (const part of page.querySelectorAll(`[data-relay-block="${root}"], [data-relay-error="${block}"]`))
    article.append(document.importNode(part, true))
  return article
}

/** @returns What starts a drawing that is new or changed. */
function show(item, article) {
  const html = article.outerHTML
  item.stale = false
  if (item.html === html) {
    item.live.element.inert = false
    return
  }
  const last = item.live?.current?.()
  item.live?.destroy?.()
  Object.assign(item, { html, scroll: undefined })
  place(item)
  return () => start(item, { path: last?.path || undefined, step: last?.step })
}

function explain({ message, repair }) {
  for (const item of shown) {
    const notice = document.createElement('p')
    notice.className = 'relay-notice'
    notice.textContent = message + ' ' + repair
    item.live?.destroy?.()
    Object.assign(item, { html: undefined, live: undefined })
    item.holder.replaceChildren(notice)
  }
}

async function draw() {
  const data = document.querySelector('[data-relay-document]')?.dataset.relayDocument
  if (!data) return
  const request = JSON.parse(data)
  const key = JSON.stringify([request.key, request.width, request.colors, theme()])
  if (key === drawnKey && shown.every(({ live, stale }) => live && !stale)) return
  work.abort()
  const { signal } = (work = new AbortController())
  const result = await render(request, signal)
  if (signal.aborted) return
  if (!result.ok) return explain(result.diagnostics[0])
  const page = pageOf(result.value)
  await loadPlayers(page)
  if (signal.aborted) return
  shown
    .map((item) => show(item, articleOf(page, result.value, Number(item.holder.dataset.line) + 1)))
    .forEach((start) => start?.())
  drawnKey = key
}

function update() {
  settle()
  void draw()
}

// The browser forgets where a map was scrolled to as soon as VS Code takes it off the page.
document.addEventListener(
  'scroll',
  ({ target }) => {
    const item = shown.find(({ live }) => live?.element.contains(target))
    if (item) item.scroll = maps(item).map((map) => [map.scrollLeft, map.scrollTop])
  },
  true,
)
window.addEventListener('vscode.markdown.updateContent', update)
new MutationObserver(() => void draw()).observe(document.body, { attributeFilter: ['data-vscode-theme-kind'] })
update()
