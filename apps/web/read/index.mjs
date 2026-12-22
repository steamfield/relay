import { mountReader } from 'relay-diagrams/reader'
import { matchesEdit, revisedName } from './files.mjs'

const get = (id) => document.getElementById(id)
const node = (tag, label = '') => {
  const el = document.createElement(tag)
  el.textContent = label
  return el
}
function action(label, callback) {
  const el = node('button', label)
  el.className = 'action'
  el.onclick = callback
  return el
}

function issueCard(label, excerpt, error) {
  const card = node('div', label)
  card.className = 'read-issue'
  card.toggleAttribute('data-error', error)
  const footer = node('footer')
  if (excerpt) card.append(node('pre', excerpt))
  const copy = action('Copy explanation', async () => {
    const text = [label, excerpt].filter(Boolean).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      copy.textContent = 'Copied'
    } catch {
      const manual = node('textarea')
      manual.setAttribute('aria-label', 'Select and copy explanation')
      manual.readOnly = true
      manual.value = text
      copy.replaceWith(manual)
      manual.select()
    }
  })
  footer.append(copy)
  card.append(footer)
  get('issues').append(card)
  return footer
}

function sourceRange(block) {
  return 'Lines ' + block.range.line + '–' + block.range.endLine
}

function describe(article, edit) {
  get('issues').replaceChildren()
  const { diagnostics, report, document: doc } = article
  if (report.status === 'none') issueCard(report.message, '', false)
  if (!diagnostics.length) return
  const lines = doc.markdown.split(/\r\n?|\n/)
  for (const d of diagnostics) {
    const { range } = d
    const label =
      (range ? 'Line ' + range.line + ', column ' + range.column + ' · ' : '') + d.message + ' ' + d.repair
    const start = range && Math.max(range.column - 60, 0)
    const excerpt = range && lines[range.line - 1]?.slice(start, range.column + 96)
    const caret = excerpt && excerpt.slice(0, range.column - start - 1).replace(/[^\t]/g, ' ') + '^'
    const footer = issueCard(label, excerpt && excerpt + '\n' + caret, d.severity === 'error')
    const block = doc.blocks[d.block - 1]
    if (block?.closed && block.mapping.length) {
      footer.append(action('Edit diagram', (event) => edit(d.block - 1, event.currentTarget)))
    }
  }
}

function navigation(reader, doc, stage, edit) {
  const jump = get('jump')
  const destinations = []
  const refresh = []
  jump.replaceChildren(new Option('Jump to…', ''))
  const add = (target, label) => {
    const option = new Option(label, String(destinations.length))
    jump.add(option)
    destinations.push(target)
    return option
  }
  for (const target of stage.querySelectorAll('h1,h2,h3,h4,h5,h6,[data-relay-block],[data-relay-error]')) {
    if (target.parentElement.closest('[data-relay-block]')) continue
    if (target.hasAttribute('data-relay-error')) {
      add(target, sourceRange(doc.blocks[Number(target.dataset.relayError)]) + ' · Source')
    } else if (target.hasAttribute('data-relay-block')) {
      const root = Number(target.dataset.relayBlock)
      const bar = node('div')
      bar.className = 'read-source'
      const details = node('details')
      const summary = node('summary')
      const pre = node('pre')
      details.append(summary, pre)
      const option = add(target, 'Diagram')
      let index
      const update = () => {
        const view = reader.current(root)?.view
        const next = doc.blocks.findIndex((b) => b.range.start === view?.range.start)
        if (next < 0 || index === next) return
        index = next
        const block = doc.blocks[index]
        option.text = sourceRange(block) + ' · ' + (view.scene.title || view.scene.path || 'Diagram')
        summary.textContent = 'Source · ' + sourceRange(block)
        pre.textContent = doc.markdown.slice(block.range.start, block.range.end)
      }
      update()
      refresh.push(update)
      const button = action('Edit diagram', () => edit(index, button, reader.current(root)?.view.scene.path))
      bar.append(details, button)
      target.after(bar)
    } else add(target, target.textContent)
  }
  get('contents').hidden = !destinations.length
  jump.onchange = () => {
    const target = destinations[jump.value]
    if (!target) return
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start' })
    jump.value = ''
  }
  return () => refresh.forEach((refreshOne) => refreshOne())
}

export function mountRead({ worker, beginEdit, notify, theme }) {
  let session
  let operation = 0
  let candidate
  let refresh
  let busy = false
  const host = get('article')
  host.addEventListener('relay-change', () => refresh?.())

  function edit(blockIndex, anchor, path) {
    const { documentId, document: doc } = session
    const block = doc.blocks[blockIndex]
    if (!block || busy) return
    beginEdit({
      documentId,
      revision: doc.revision,
      blockIndex,
      path,
      range: block.range,
      anchor,
      offset: anchor.getBoundingClientRect().top,
      source: doc.markdown,
    })
  }

  function display(article) {
    session.document = article.document
    get('filename').textContent = session.name + (session.dirty ? ' · Edited' : '')
    get('download').hidden = !session.dirty
    describe(article, edit)
    session.stage.querySelectorAll('.read-source').forEach((el) => el.remove())
    refresh = navigation(session.reader, article.document, session.stage, edit)
  }

  function cancelOpen() {
    operation++
    candidate?.destroy()
    candidate = undefined
  }

  // Stage a replacement separately. Failed decoding, malformed new files and
  // cancellation must all leave the existing player's history untouched.
  async function open(input) {
    if (busy) return false
    cancelOpen()
    const turn = operation
    notify('Opening Markdown…')
    const { name, markdown, error } = await input
    if (turn !== operation) return false
    if (error) {
      notify(error, true)
      return false
    }
    const stage = node('div')
    const documentId = 'read-' + turn
    const mounted = mountReader(stage, { instanceId: documentId, worker, plainFlowcharts: true })
    if (!mounted.ok) {
      notify(mounted.diagnostics[0].message, true)
      return false
    }
    candidate = mounted.value
    const style = theme()
    let result = await candidate.update(markdown, { documentId, theme: style })
    if (turn !== operation) return false
    if (style !== theme() && result.ok)
      result = await candidate.update(markdown, { documentId, theme: theme() })
    if (turn !== operation) return false
    if (!result.ok) {
      cancelOpen()
      notify(result.diagnostics[0].message + ' ' + result.diagnostics[0].repair, true)
      return false
    }
    session?.reader.destroy()
    session = { reader: candidate, stage, name, documentId, dirty: false }
    candidate = undefined
    host.replaceChildren(stage)
    display(result.value)
    notify('')
    return true
  }

  async function update(markdown, dirty) {
    busy = true
    try {
      const result = await session.reader.update(markdown, { documentId: session.documentId, theme: theme() })
      if (!result.ok) {
        notify(result.diagnostics[0].message, true)
        return false
      }
      session.dirty ||= dirty
      display(result.value)
      return true
    } finally {
      busy = false
    }
  }

  get('download').onclick = () => {
    const link = node('a')
    link.download = revisedName(session.name)
    link.href = URL.createObjectURL(
      new Blob([session.document.markdown], { type: 'text/markdown;charset=utf-8' }),
    )
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  return {
    open,
    cancelOpen,
    active: () => !!session,
    dirty: () => !!session?.dirty,
    async setTheme() {
      if (session && !busy) await update(session.document.markdown, false)
    },
    async apply(request, proposed) {
      if (busy || !matchesEdit(session, request, proposed)) {
        notify('This document changed. Return to Read and reopen the diagram before applying changes.', true)
        return false
      }
      cancelOpen()
      return update(proposed.markdown, true)
    },
    restore(request) {
      const button = [...host.querySelectorAll('.read-source button')].find((el) => {
        const index = Number(el.parentElement.previousElementSibling.dataset.relayBlock)
        return session.reader.current(index)?.view.range.start === request.range.start
      })
      const target = request.anchor.isConnected ? request.anchor : button || get('paste')
      target.focus({ preventScroll: true })
      window.scrollBy(0, target.getBoundingClientRect().top - request.offset)
    },
    destroy() {
      cancelOpen()
      session?.reader.destroy()
    },
  }
}
