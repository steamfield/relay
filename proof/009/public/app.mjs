/** Manage local drafts, source revisions and width variants. Readers never import layout. */
import { explore } from './explorer.mjs'
const get = (id) => document.getElementById(id)
const figures = get('figures'),
  source = get('source'),
  failure = get('failure'),
  status = get('state')
const buttons = [...document.querySelectorAll('[data-example]')]
const widths = [1088, 688, 328, 288]
const slot = () => widths.find((w) => w <= Math.round(figures.getBoundingClientRect().width)) ?? 288
let revision = 0,
  readers = [],
  worker,
  request,
  selected,
  drafts = {}
const variants = new Map()
function stop() {
  revision++
  worker?.terminate()
  request?.abort()
  worker = request = null
}
function showIssues(issues) {
  failure.hidden = !issues.length
  failure.textContent = issues
    .map(
      (d) =>
        (d.line ? 'Line ' + d.line + ', column ' + d.column + ' · ' : '') + d.message + ' ' + (d.repair || ''),
    )
    .join('\n')
}
function reflow() {
  const width = slot()
  if (variants.has(width)) for (const reader of readers) reader.reflow(width, variants.get(width))
}
function reset() {
  for (const reader of readers) reader.destroy()
  readers = []
  variants.clear()
  figures.replaceChildren()
}
async function load(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load ' + url)
  return response
}
const stylesheets = () =>
  Promise.all(
    ['base-page', 'base-ink', 'reader', 'ink'].map(async (name) =>
      new CSSStyleSheet().replace(await (await load('/' + name + '.css')).text()),
    ),
  )
function render(explicit = false) {
  stop()
  reset()
  showIssues([])
  const id = revision
  status.textContent = 'Preparing diagram…'
  request = new AbortController()
  function fail(error) {
    if (id !== revision) return
    console.error(error)
    stop()
    reset()
    showIssues([{ message: 'Could not prepare the diagram.', repair: error.message }])
    status.textContent = 'Check preview'
  }
  function focus() {
    if (!explicit) return
    const target = failure.hidden ? figures : failure
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
  }
  async function compile() {
    const response = await fetch('/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: source.value }),
      signal: request.signal,
    })
    const payload = await response.json(),
      styles = await stylesheets()
    if (id !== revision) return
    const issues = response.ok ? payload.diagnostics : [payload]
    showIssues(issues)
    if (!payload.roots?.length) {
      status.textContent = 'Check source'
      focus()
      return
    }
    const startWidth = slot()
    worker = new Worker('/layout-worker.mjs', { type: 'module' })
    worker.onerror = fail
    worker.onmessage = (event) => {
      try {
        applyVariant(event.data)
      } catch (error) {
        fail(error)
      }
    }
    function applyVariant(data) {
      if (id !== revision) return
      if (data.failure) return fail(new Error(data.failure))
      variants.set(data.width, data.records)
      if (!readers.length && variants.has(slot())) {
        for (const root of payload.roots) {
          const host = document.createElement('relay-figure')
          figures.append(host)
          readers.push(explore(host, root, styles))
        }
        reflow()
        status.textContent = issues.length ? 'Check diagnostics' : ''
        focus()
      } else reflow()
      if (variants.size === widths.length) {
        worker.terminate()
        worker = null
      }
    }
    worker.postMessage({ roots: payload.roots, widths: [startWidth, ...widths.filter((w) => w !== startWidth)] })
  }
  compile().catch(fail)
}
function choose(name) {
  if (!Object.hasOwn(drafts, name)) return
  selected = name
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.example === name))
  get('more').value = buttons.some((b) => b.dataset.example === name) ? '' : name
  source.value = drafts[name]
  source.scrollTop = 0
  history.replaceState(null, '', '#' + name)
  render()
}
source.oninput = () => {
  if (selected) drafts[selected] = source.value
  if (!readers.length) {
    stop()
    showIssues([{ message: 'Source changed.', repair: 'Render to preview your edits.' }])
  }
  status.textContent = 'Edited · Render to update'
}
get('edit').onclick = () => {
  source.focus({ preventScroll: true })
  get('editor').scrollIntoView({ block: 'start' })
}
get('render').onclick = () => render(true)
source.onkeydown = (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    render(true)
  }
}
for (const id of ['desktop', 'phone'])
  get(id).onclick = () => {
    figures.classList.toggle('phone', id === 'phone')
    for (const mode of ['desktop', 'phone']) get(mode).setAttribute('aria-pressed', String(mode === id))
    reflow()
  }
new ResizeObserver(reflow).observe(figures)
try {
  drafts = await (await load('/examples')).json()
  for (const b of buttons) b.onclick = () => choose(b.dataset.example)
  get('more').onchange = (e) => choose(e.target.value)
  window.onhashchange = () => choose(location.hash.slice(1))
  if (!revision) choose(Object.hasOwn(drafts, location.hash.slice(1)) ? location.hash.slice(1) : 'shop')
} catch (error) {
  status.textContent = 'Examples unavailable · Paste Markdown'
  console.error(error)
}
