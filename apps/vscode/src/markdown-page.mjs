/** Draws and plays Relay's diagrams inside VS Code's own Markdown preview. */
import { renderMarkdown } from '@steamfield/relay/reader'
import { loadPlayers } from '@steamfield/relay/bootstrap'
import { enhance } from '../../../dist/reader/bootstrap.js'
import { drawWith } from './look.mjs'
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import '@steamfield/relay/fonts/bitter.css'
import '@steamfield/relay/fonts/rubik.css'
import './markdown-page.css'

/**
 * One fence of the page. `html`, `root` and `live` are missing until it's drawn. `root` is the path its views start
 * with. `step` is the one the reader last asked for by itself. `stale` marks the drawing of an earlier text.
 * @typedef {{ holder: HTMLElement, text: string, html?: string, root?: string, live?: object, scroll?: number[][], step?: string, stale?: boolean }} Item
 */

/** @type {Item[]} In the order of the page. */
let shown = []
let drawn = {}
let work = new AbortController()

// VS Code also takes every element with an ID out of a drawing it removes, so the figures are remembered.
const inFigures = (item, selector) => item.live.figures.flatMap((figure) => [...figure.querySelectorAll(selector)])
const maps = (item) => inFigures(item, '.relay-map')
const details = (item) => inFigures(item, 'details')

/** Writes a drawing into its fence. Place every drawing before starting one: a plan looks for the parts it links to. */
function place(item) {
  const article = document.createRange().createContextualFragment(item.html).firstElementChild
  // VS Code jumps to the source on a double click, which is also two quick presses of Next.
  article.addEventListener('dblclick', (event) => {
    if (event.target.closest('a, button, input, summary')) event.stopPropagation()
  })
  article.addEventListener('click', () => (item.step = undefined), true)
  article.addEventListener('relay-select', ({ detail }) => {
    if (detail.alone) item.step = detail.step
  })
  item.holder.replaceChildren(article)
  item.live = { element: article, figures: [...article.querySelectorAll('figure')] }
}

/** Makes a placed drawing play and open, from where a reader was. */
function start(item, selection, position) {
  const { element, figures } = item.live
  const block = element.querySelector('[data-relay-block]')
  if (!block) return
  const result = enhance(block, selection, () => {}, position)
  if (result.ok) item.live = { ...result.value, element, figures }
  else console.error('Relay could not play a diagram', result.diagnostics[0])
}

/**
 * Puts a fresh copy of the drawing in its place, because VS Code took the old one apart or its page changed.
 * @returns What starts the copy as the reader left the old one.
 */
function rebuild(item) {
  const { live, scroll, step } = item
  const playing = inFigures(item, '.relay-controls button').some((button) => button.textContent.trim() === 'Pause')
  const open = details(item).map((section) => section.open)
  const position = live.position?.()
  const followed = maps(item).map(({ dataset: { trace, hop } }) => ({ trace, hop }))
  live.destroy?.()
  place(item)
  item.live.element.inert = !!item.stale
  return () => {
    start(item, {}, position)
    for (const [index, { dataset }] of maps(item).entries())
      for (const [name, value] of Object.entries(followed[index] ?? {})) if (value) dataset[name] = value
    details(item).forEach((section, index) => {
      if (open[index] === undefined || open[index] === section.open) return
      // A story pauses when a reader opens its walkthrough. Opening it again here isn't that.
      section.addEventListener('toggle', (event) => event.stopImmediatePropagation(), { capture: true, once: true })
      section.open = open[index]
    })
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
  const unused = new Set(before)
  shown = [...document.querySelectorAll('[data-relay-fence]')].map((holder) => ({ holder, text: holder.dataset.relayFence }))
  const adopt = (choose) => {
    for (const [index, item] of shown.entries()) {
      const old = !before.includes(item) && choose(item, index)
      if (old && unused.delete(old)) shown[index] = Object.assign(old, item, { stale: old.stale || old.text !== item.text })
    }
  }
  const aligned = shown.length === before.length
  // The same place comes first, so two equal diagrams don't trade their steps.
  adopt(({ text }, index) => aligned && before[index].text === text && before[index])
  adopt(({ text }) => before.find((old) => unused.has(old) && old.text === text))
  adopt((_, index) => aligned && unused.has(before[index]) && before[index])
  for (const { live } of unused) live?.destroy?.()
  shown
    .filter(({ live, holder }) => live && live.element.parentElement !== holder)
    .map(rebuild)
    .forEach((start) => start())
}

const mode = () => (/^vscode-(high-contrast-)?light$/.test(document.body.dataset.vscodeThemeKind) ? 'light' : 'dark')

async function render({ text, width, theme, colors }, signal) {
  const options = { instanceId: 'relay-preview', plain: 'warn', mode: mode(), width, signal }
  // The side preview says what's wrong with a setting that can't be used.
  const { result } = await drawWith({ theme, colors }, (look) => renderMarkdown(text, { ...options, ...look }))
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
function drawingOf(page, { document: { blocks }, roots }, line) {
  const block = blocks.findIndex(({ range }) => range.line === line)
  const index = roots.findIndex(({ views }) => views[0].fence.line === line)
  const article = document.importNode(page, false)
  article.dataset.relayHistory = 'off'
  for (const part of page.querySelectorAll(`[data-relay-block="${index}"], [data-relay-error="${block}"]`))
    article.append(document.importNode(part, true))
  // Only connected views have a path of their own. An unnamed root gets another one when a diagram is added above it.
  return { html: article.outerHTML, root: article.querySelector('[data-relay-root]') ? roots[index].path : 'diagram' }
}

/** @returns What starts a drawing that is new or changed. */
function show(item, { html, root }) {
  const { html: previous, root: from, live, stale } = item
  item.stale = false
  if (previous === html) {
    live.element.inert = false
    return
  }
  Object.assign(item, { html, root })
  if (live && !stale && from === root) return rebuild(item)
  const last = live?.current?.()
  live?.destroy?.()
  item.scroll = undefined
  place(item)
  return () => start(item, last ? { path: root + last.path.slice(from.length), step: last.step } : {})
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
  // Whatever is still being drawn is for an earlier page, also when this one turns out to need nothing.
  work.abort()
  const { signal } = (work = new AbortController())
  const data = document.querySelector('[data-relay-document]:has(+ [data-relay-fence])')?.dataset.relayDocument
  if (!data) return
  const request = JSON.parse(data)
  const key = JSON.stringify([request.key, request.width, request.theme, request.colors, mode()])
  // A notice names lines, so any edit can make it wrong.
  const current = key === drawn.key && (!drawn.notices || request.text === drawn.text)
  if (current && shown.every(({ live, stale }) => live && !stale)) return
  const result = await render(request, signal)
  if (signal.aborted) return
  if (!result.ok) return explain(result.diagnostics[0])
  const page = pageOf(result.value)
  await loadPlayers(page)
  if (signal.aborted) return
  shown
    .map((item) => show(item, drawingOf(page, result.value, Number(item.holder.dataset.line) + 1)))
    .forEach((start) => start?.())
  drawn = { key, text: request.text, notices: !!page.querySelector('[data-relay-error]') }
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
if (document.querySelector('.markdown-body')) update()
else
  // Both scripts load on their own, so this one can run before VS Code has written the page. It says nothing when it does.
  new MutationObserver((_, observer) => {
    if (!document.querySelector('.markdown-body')) return
    observer.disconnect()
    update()
  }).observe(document.body, { childList: true })
