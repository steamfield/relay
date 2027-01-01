/** Mount the latest preview and send its selection back to the editor. */
import { spelledPath } from '@steamfield/relay/source'
import { loadPlayers, mountArticle } from '@steamfield/relay/bootstrap'
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import '@steamfield/relay/fonts/bitter.css'
import '@steamfield/relay/fonts/rubik.css'
import './panel.css'

const api = acquireVsCodeApi()
const target = document.getElementById('target')
const errors = document.getElementById('errors')
const article = document.querySelector('main')
article.dataset.relayHistory = 'off'
const save = document.getElementById('save')
const source = document.getElementById('source')
let mounted, previous, pending, held
let generation = 0

function selection(op) {
  if (!mounted || pending) return
  const active = mounted.current()
  if (!active) return
  const root = Number(active.element.dataset.relayBlock)
  const path = active.path || previous.roots[root][0].path
  const view = previous.roots[root].find((item) => item.path === path)
  if (!view) return
  target.textContent =
    (path === 'diagram' ? view.title || 'Line ' + view.line : spelledPath(path)) + ' · ' + (active.step || 'poster')
  save.disabled = source.disabled = false
  api.postMessage({ op, ticket: previous.ticket, root, path, step: active.step })
}
article.addEventListener('relay-change', () => selection('select'))
save.addEventListener('click', () => selection('export'))
source.addEventListener('click', () => selection('reveal'))

function restore(message) {
  const active = held ?? mounted?.current()
  if (!active || previous.ticket.uri !== message.ticket?.uri) return {}
  const rootIndex = Number(active.element.dataset.relayBlock)
  const root = previous.roots[rootIndex][0]
  const same = (views) => views[0].path === root.path && views[0].title === root.title
  if (!message.roots?.[rootIndex] || !same(message.roots[rootIndex])) return {}
  // Diagrams without a name look alike. While their number stays the same, the one in the same place is the best guess.
  const alone = [previous, message].every(({ roots }) => roots.filter(same).length === 1)
  if (!alone && previous.roots.length !== message.roots.length) return {}
  return { rootIndex, path: active.path || undefined, step: active.step }
}

function show(message) {
  const turn = ++generation
  target.textContent =
    message.message ?? (message.op === 'pending' ? 'Updating preview…' : 'No Relay diagrams')
  save.disabled = source.disabled = true
  pending = true
  errors.replaceChildren()
  if (message.op === 'pending' && !message.clear) {
    // Pausing a step on its way selects the one before it, so the reader's place is taken first.
    held ??= mounted?.current()
    previous?.roots?.forEach((_, i) => mounted?.current(i)?.player?.pause())
    article.inert = true
    return
  }
  const options = restore(message)
  held = undefined
  mounted?.destroy()
  mounted = undefined
  previous = undefined
  article.replaceChildren()
  article.inert = false
  if (message.op !== 'render') {
    if (message.empty) target.textContent = 'Open a Markdown file to continue.'
    return
  }
  previous = message
  for (const [index, item] of message.findings.entries()) {
    const button = document.createElement('button')
    button.textContent =
      (item.range ? 'Line ' + item.range.line + ' · ' : '') + item.message + ' ' + item.repair
    button.disabled = !item.range
    button.onclick = () => api.postMessage({ op: 'problem', ticket: message.ticket, index })
    errors.append(button)
  }
  if (!message.html) return
  article.innerHTML = message.html
  void mount(turn, options)
}

async function mount(turn, options) {
  const loaded = await loadPlayers(article)
  if (turn !== generation) return
  if (!loaded.ok) errors.append(loaded.diagnostics[0].message)
  const result = mountArticle(article, options)
  if (!result.ok) {
    target.textContent = result.diagnostics[0].message
    return
  }
  mounted = result.value
  pending = false
  selection('select')
}
window.addEventListener('message', (event) => {
  if (['error', 'pending', 'render'].includes(event.data?.op)) show(event.data)
})
window.addEventListener('pagehide', () => {
  generation++
  mounted?.destroy()
})
api.postMessage({ op: 'ready' })
