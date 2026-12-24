import { mount } from '@steamfield/relay/player'
import { mountExplorer } from '@steamfield/relay/explorer'
import { renderSvg } from '@steamfield/relay/render'

const get = (id) => document.getElementById(id)
const figures = get('figures'),
  source = get('source'),
  state = get('state'),
  failure = get('failure')
const buttons = [...document.querySelectorAll('[data-example]')]
const drafts = await (await fetch('/examples')).json()
const params = new URLSearchParams(location.search)
const requested = params.get('case') ?? ''
let dark = params.has('theme')
  ? params.get('theme') === 'dark'
  : matchMedia('(prefers-color-scheme:dark)').matches
let selected,
  worker,
  prepared,
  records = [],
  article = params.has('article'),
  active = 0,
  stale = false
let initialPath = requested.startsWith('platform-')
  ? 'shop.' + requested.slice(9).replaceAll('-', '.')
  : undefined
let initialStep = params.get('step')
function displayTheme() {
  document.documentElement.toggleAttribute('data-dark', dark)
  get('theme').setAttribute('aria-pressed', String(dark))
}
function dispose() {
  for (const record of records) record.controller?.destroy()
  records = []
  figures.replaceChildren()
}
function show(issues, report) {
  failure.replaceChildren()
  failure.hidden = !issues.length
  for (const issue of issues) {
    const line = document.createElement('div'),
      range = issue.range
    if (range) {
      const jump = document.createElement('button')
      jump.textContent = 'Line ' + range.line + ', column ' + range.column
      jump.onclick = () => {
        source.focus()
        source.setSelectionRange(range.start, range.end)
      }
      line.append(jump)
    }
    line.append(issue.message + ' ' + (issue.repair ?? ''))
    if (range) {
      const excerpt = document.createElement('code')
      excerpt.textContent =
        source.value.split('\n')[range.line - 1] + '\n' + ' '.repeat(Math.min(range.column - 1, 180)) + '^'
      line.append(excerpt)
    }
    failure.append(line)
  }
  if (report && issues.length) {
    const details = document.createElement('details'),
      title = document.createElement('summary'),
      text = document.createElement('pre')
    title.textContent = 'Validation report (JSON)'
    text.textContent = JSON.stringify(report, null, 2)
    details.append(title, text)
    failure.append(details)
  }
}
function updateExport() {
  const record = records[active]
  get('save').disabled = stale || !record || article || !!worker || !prepared?.report.valid
  get('article').disabled = stale || !prepared
  if (!record || article) return
  const view = record.view()
  const step = record.element.querySelector('.relay-steps [aria-pressed=true]')
  get('save').textContent =
    'Save SVG' +
    (step
      ? ' · ' + step.textContent
      : records.length > 1
        ? ' · ' + (view.scene.title || 'Diagram ' + (active + 1))
        : '') +
    ' ↓'
}
function build(paths = []) {
  dispose()
  get('article').setAttribute('aria-pressed', String(article))
  const issues = [...prepared.diagnostics]
  active = 0
  for (const [i, root] of prepared.roots.entries()) {
    const template = document.createElement('template')
    template.innerHTML = root.html
    const element = template.content.firstElementChild
    figures.append(element)
    const connected = element.hasAttribute('data-relay-root')
    const mounted = article
      ? null
      : connected
        ? mountExplorer(element, { path: paths[i] ?? initialPath })
        : mount(element)
    if (mounted && !mounted.ok) issues.push(...mounted.diagnostics)
    const controller = mounted?.value
    const view = () => root.views.find((v) => v.scene.path === controller?.current?.()) ?? root.views[0]
    records.push({ controller, element, view })
    if (initialStep && controller) {
      const player = connected ? controller.player() : controller
      const selection = player?.select(initialStep)
      if (selection && !selection.ok) issues.push(...selection.diagnostics)
    }
  }
  initialPath = initialStep = undefined
  if (!records.length && !issues.length)
    issues.push({ message: prepared.report.message, repair: 'Use a mermaid fence with a flowchart.' })
  show(issues, prepared.report)
  updateExport()
}
// Only a uniquely matching parent at the same position inherits an open path.
// Repeated identical roots have no persistent identity after a document edit.
function retainedPaths(previous, next) {
  const identity = (root) => {
    const scene = root.views[0].scene
    return JSON.stringify([root.path, scene.title])
  }
  const oldKeys = previous?.roots.map(identity) ?? []
  const newKeys = next.roots.map(identity)
  return newKeys.map((key, i) => {
    if (
      oldKeys[i] !== key ||
      oldKeys.lastIndexOf(key) !== oldKeys.indexOf(key) ||
      newKeys.lastIndexOf(key) !== newKeys.indexOf(key)
    )
      return
    return records[i]?.controller?.current?.()
  })
}
function render(explicit = false) {
  worker?.terminate()
  const draft = source.value
  state.textContent = 'Preparing diagram…'
  get('save').disabled = true
  const job = (worker = new Worker('/compile.js', { type: 'module' }))
  job.onerror = (event) => {
    if (worker !== job) return
    job.terminate()
    state.textContent = 'Preview unavailable'
    show([{ message: 'The diagram compiler stopped.', repair: 'Refresh to reload the local compiler.' }])
    console.error(event.message)
  }
  job.onmessage = ({ data }) => {
    if (worker !== job) return
    job.terminate()
    worker = undefined
    if (data.ok && records.length && !data.value.roots.length && !data.value.report.valid) {
      show(data.value.diagnostics, data.value.report)
      state.textContent = 'Check Markdown'
    } else if (!data.ok) {
      show(data.diagnostics)
      state.textContent = 'Check Markdown'
    } else {
      const paths = retainedPaths(prepared, data.value)
      prepared = data.value
      stale = false
      figures.removeAttribute('data-stale')
      build(paths)
      state.textContent = failure.hidden ? '' : 'Check Markdown'
    }
    if (explicit) {
      const target = failure.hidden ? figures : failure
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'start' })
    }
  }
  job.postMessage(draft)
}
function choose(name) {
  if (!Object.hasOwn(drafts, name)) return
  dispose()
  prepared = undefined
  stale = false
  figures.removeAttribute('data-stale')
  show([])
  selected = name
  source.value = drafts[name]
  source.scrollTop = 0
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.example === name))
  get('more').value = buttons.some((b) => b.dataset.example === name) ? '' : name
  history.replaceState(null, '', '/#' + name)
  window.scrollTo(0, 0)
  render()
}
source.oninput = () => {
  drafts[selected] = source.value
  worker?.terminate()
  worker = undefined
  stale = true
  if (records.length) {
    figures.setAttribute('data-stale', '')
    for (const { controller } of records) {
      if (controller?.player) controller.player()?.pause()
      else controller?.pause()
    }
  }
  show([])
  state.textContent = 'Edited · Render to update'
  updateExport()
}
get('save').onclick = () => {
  if (get('save').disabled) return
  const { scene } = records[active].view()
  const selectedStep = records[active].element.querySelector('.relay-steps [aria-current=step]')
  const step =
    selectedStep && scene.story
      ? scene.story.steps[[...records[active].element.querySelectorAll('.relay-stop')].indexOf(selectedStep)]
          ?.id
      : undefined
  const variant = [...records[active].element.querySelectorAll('.relay-map svg[data-layout]')].find(
    (el) => el.getBoundingClientRect().width,
  )?.dataset.layout
  const svg = renderSvg(scene, { layout: variant, theme: dark ? 'dark' : 'light', step })
  if (!svg.ok) return show(svg.diagnostics)
  const link = document.createElement('a')
  link.download = [selected, scene.path, step].filter(Boolean).join('-') + '.svg'
  link.href = URL.createObjectURL(new Blob([svg.value], { type: 'image/svg+xml' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
for (const type of ['click', 'focusin', 'relay-view'])
  figures.addEventListener(type, (event) => {
    const index = records.findIndex((record) => record.element.contains(event.target))
    if (index !== -1) active = index
    updateExport()
  })
figures.addEventListener('relay-draw', () => queueMicrotask(updateExport), true)
figures.addEventListener('relay-error', (event) => show(event.detail.diagnostics ?? event.detail), true)
get('article').onclick = () => {
  if (!prepared || stale) return
  article = !article
  build(records.map((r) => r.controller?.current?.()))
}
get('edit').onclick = () => {
  source.focus({ preventScroll: true })
  get('editor').scrollIntoView({ block: 'start' })
}
get('render').onclick = () => render(true)
source.onkeydown = (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    render(true)
  }
}
function resize(mode) {
  figures.classList.toggle('phone', mode === 'phone')
  for (const size of ['phone', 'desktop']) get(size).setAttribute('aria-pressed', String(size === mode))
}
for (const size of ['phone', 'desktop']) get(size).onclick = () => resize(size)
get('theme').onclick = () => {
  dark = !dark
  displayTheme()
}
displayTheme()
resize(params.get('layout') === 'compact' ? 'phone' : 'desktop')
for (const b of buttons) b.onclick = () => choose(b.dataset.example)
get('more').onchange = (event) => choose(event.target.value)
window.onhashchange = () => choose(location.hash.slice(1))
const first = location.hash.slice(1) || requested
choose(Object.hasOwn(drafts, first) ? first : initialPath ? 'platform' : 'shop')
