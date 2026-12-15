/** Own source revisions and ignore results superseded by an edit or resize. */
import { mount } from './view.mjs'
const element = (id) => document.getElementById(id)
const source = element('source'),
  preview = element('preview'),
  failure = element('failure')
const status = element('state')
const choices = [...document.querySelectorAll('[data-example]')]
let revision = 0,
  current,
  submitted = '',
  targetWidth = 0,
  drafts = {},
  selected = '',
  saved
const width = () =>
  Math.max(
    288,
    Math.min(
      preview.classList.contains('phone') ? 328 : 1120,
      Math.floor(preview.parentElement.getBoundingClientRect().width),
    ),
  )
const stale = () => {
  status.textContent = 'Edited · Render to update'
}

function report(issue) {
  preview.hidden = true
  failure.hidden = false
  const location = issue.line ? 'Line ' + issue.line + ', column ' + issue.column + '. ' : ''
  failure.textContent = location + issue.message + ' ' + issue.repair
  status.textContent = 'Check source'
}

async function render({ resize = false, focus = false } = {}) {
  const id = ++revision
  if (!resize) submitted = source.value
  const text = submitted
  if (!resize) saved = undefined
  else if (current) saved = current.snapshot()
  current?.destroy()
  current = null
  preview.hidden = false
  failure.hidden = true
  preview.setAttribute('aria-busy', 'true')
  targetWidth = width()
  status.textContent = 'Rendering…'
  try {
    const response = await fetch('/render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: text, width: targetWidth }),
    })
    const payload = await response.json()
    if (id !== revision) return
    if (response.ok) {
      current = mount(payload, saved)
      if (source.value === text) status.textContent = ''
      else stale()
    } else report(payload)
  } catch (error) {
    if (id !== revision) return
    console.error('Preview failed', error)
    report({ message: 'Could not display the diagram.', repair: 'Check the local server and render again.' })
  } finally {
    if (id === revision) {
      preview.removeAttribute('aria-busy')
      if (focus) {
        const target = failure.hidden ? preview : failure
        target.focus({ preventScroll: true })
        target.scrollIntoView({ block: 'start' })
      }
    }
  }
}

function choose(name) {
  selected = name
  choices.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.example === name)))
  source.value = drafts[name]
  source.scrollTop = 0
  render()
}

function resize() {
  if (width() === targetWidth) return
  if (current || preview.hasAttribute('aria-busy') || (!failure.hidden && source.value === submitted))
    render({ resize: true })
}
for (const mode of ['desktop', 'phone'])
  element(mode).onclick = () => {
    preview.classList.toggle('phone', mode === 'phone')
    for (const id of ['desktop', 'phone']) element(id).setAttribute('aria-pressed', String(mode === id))
    resize()
  }
source.oninput = () => {
  ++revision
  drafts[selected] = source.value
  if (preview.hasAttribute('aria-busy')) {
    preview.removeAttribute('aria-busy')
    preview.hidden = true
  }
  stale()
}
element('edit').onclick = () => {
  source.focus({ preventScroll: true })
  element('editor').scrollIntoView({ block: 'start' })
}
element('render').onclick = () => render({ focus: true })
source.onkeydown = (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault()
    render({ focus: true })
  }
}
new ResizeObserver(resize).observe(preview.parentElement)
try {
  const response = await fetch('/examples')
  if (!response.ok) throw new Error('Example request failed with ' + response.status)
  drafts = await response.json()
  for (const button of choices) {
    button.onclick = () => choose(button.dataset.example)
    button.disabled = false
  }
  if (revision === 0 && !source.value) choose('foreman')
} catch (error) {
  console.error('Examples failed', error)
  status.textContent = 'Examples unavailable · Paste Markdown or reload'
}
