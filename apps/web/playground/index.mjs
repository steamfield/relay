/** Coordinate source edits, preview navigation and exports. */
import { mountReader } from '../../../dist/reader/session.js'
import { mountColors } from './colors.ts'
import { spelledPath } from '../../../dist/paths.js'
import { renderSvg } from '@steamfield/relay/render'
import { diagramsOf, encodeLink, fenceInLink, LONG_LINK } from '@steamfield/relay/link'
import { loadCompiler, scopeReport, scope, proposal, copyText, normalize, preserveLines } from './source.mjs'
import { markup, highlight, linkNotice, copyText as copyClipboard } from './ui.mjs'
import { download } from '../download.mjs'
import { diagnostics } from './diagnostics.mjs'
import { mountParts } from './parts.mjs'
import { mountCanvas } from './canvas.mjs'
import { loadView, saveView } from './preferences.mjs'
import './style.css'
import './colors.css'
import './parts.css'

/** Where an edit of the parts leads, unless the author has undone it or changed it since. */
function destinationIn(compiler, { source, destination: { index, path } }) {
  const doc = compiler.compileDocument(source)
  const start = doc.ok && doc.value.blocks[index]?.range.start
  const isThere = doc.ok && doc.value.roots.some(({ views }) =>
    views.some((view) => view.path === path && view.fence.start === start))
  return isThere ? { path, blockIndex: index } : undefined
}

/** Check the whole destination before asking the reader to move, so a missing step opens the usual view. */
function linkedPlace(doc, { fence, path, step }) {
  const block = fence && doc.blocks[fence - 1]
  if (fence && !block) return { notice: `This link has no diagram number ${fence}.` }
  const views = doc.roots.flatMap((root) => root.views).filter((view) =>
    (!block || view.fence.start === block.range.start) &&
    (!path || path === view.path || path === spelledPath(view.path)),
  )
  if (!views.length) {
    if (path) return { notice: `This link has no diagram called ${path}.` }
    if (fence) return { notice: `Relay couldn’t draw diagram number ${fence}.` }
    return { notice: `This link has no step called ${step}.` }
  }
  if (path && views.length > 1) return { notice: `More than one diagram is called ${path}.` }
  const [view] = views
  if (step && !view.story?.steps.some((item) => item.id === step))
    return { notice: `This diagram has no step called ${step}.` }
  const blockIndex = doc.blocks.findIndex((b) => b.range.start === view.fence.start)
  return { place: { blockIndex, path: view.path, step } }
}

/** Mount a draft editor and its diagram preview in the workspace. */
export function mountPlayground(container, { onApply, onCancel, onChange, onDrawn, changeMode, worker, onSave, theme }) {
  container.classList.add('pg')
  container.innerHTML = markup
  const ui = Object.fromEntries([...container.querySelectorAll('[data-pg]')].map((el) => [el.dataset.pg, el]))
  const { value: reader } = mountReader(ui.article, { instanceId: 'playground', plain: onSave ? 'warn' : true, worker })
  const input = ui.input
  const parts = mountParts(ui, { change, show: (range) => (showSource(true), jump(range)) })
  if (onSave) {
    ui.save.removeAttribute('aria-label')
    ui.save.title = 'Save'
    ui.save.textContent = 'Save'
    ui.save.classList.add('pg-primary')
    ui.link.textContent = 'Copy reference'
    ui.edit.hidden = true
  }
  let draft,
    host,
    saved,
    session = 0,
    sequence = 0,
    timer,
    toast,
    pending,
    applying,
    destroyed
  let mode = document.documentElement.dataset.mode ?? 'light'
  const phone = matchMedia('(max-width: 760px)')
  const announce = (message) => {
    clearTimeout(toast)
    ui.notice.hidden = false
    ui.notice.textContent = message
    toast = setTimeout(() => (ui.notice.hidden = true), 3600)
  }
  const copy = (text) => copyClipboard(ui, text, announce)
  const palette = mountColors(ui.panel, mode, {
    theme,
    copy,
    changeMode,
    redraw: () => schedule(false, null),
  })
  const sync = () => {
    ui.numbers.style.transform = 'translateY(' + -input.scrollTop + 'px)'
    ui.colors.style.transform = 'translate(' + -input.scrollLeft + 'px,' + -input.scrollTop + 'px)'
  }
  function position() {
    const text = input.value.slice(0, input.selectionStart)
    ui.position.textContent =
      'Ln ' + text.split('\n').length + '   Col ' + (text.length - text.lastIndexOf('\n'))
  }
  function pane(preview, colors = false) {
    ui.panel.hidden = !colors
    ui.paletteTab.setAttribute('aria-pressed', String(colors))
    container.classList.toggle('pg-preview', preview)
    ui.previewTab.setAttribute('aria-pressed', String(preview))
    ui.sourceTab.setAttribute('aria-pressed', String(!preview && !colors))
    if (preview) scrollToTarget()
    if (!preview && !colors) {
      input.focus({ preventScroll: true })
      sync()
    }
  }
  ui.paletteTab.onclick = () => pane(false, true)
  ui.previewTab.onclick = () => pane(true)
  ui.sourceTab.onclick = () => pane(false)
  const view = loadView()
  function showSource(shown) {
    container.classList.toggle('pg-wide', !shown)
    ui.expand.setAttribute('aria-pressed', String(!shown))
    ui.expandLabel.textContent = shown ? 'Hide source' : 'Show source'
  }
  ui.expand.onclick = () => {
    view.sourceHidden = !container.classList.contains('pg-wide')
    showSource(!view.sourceHidden)
    saveView(view)
  }
  showSource(!view.sourceHidden)
  const canvas = mountCanvas(ui, view.size, (size) => {
    view.size = size
    saveView(view)
  })
  function jump({ start, end }) {
    pane(false)
    input.setSelectionRange(start, end)
    input.scrollTop = Math.max(
      0,
      (input.value.slice(0, start).split('\n').length - 3) * parseFloat(getComputedStyle(input).lineHeight),
    )
    input.scrollLeft = Math.max(0, (start - input.value.lastIndexOf('\n', start - 1) - 10) * 8)
  }
  function repair({ start, end, expected, insert, revision }) {
    if (
      pending ||
      draft.article?.document.revision !== revision ||
      input.value.slice(start, end) !== expected
    )
      return announce('Source changed. Review the latest suggestion.')
    jump({ start, end: start })
    input.setRangeText(insert, start, start, 'end')
    change()
  }

  function selected() {
    if (pending || !draft?.report?.valid || draft.error) return
    const current = reader.current()
    if (!current) return
    const { root, view, element, step } = current
    const scene = view.scene
    const repeated = draft.article.roots.some(({ views }) =>
      views.some((other) => other.scene.path === scene.path && other.fence.start !== view.fence.start),
    )
    const svg = [...element.querySelectorAll('.relay-map svg[data-layout]')].find(
      (el) => el.getBoundingClientRect().width,
    )
    const layout = svg?.dataset.layout ?? 'wide'
    const poster = scene.story?.steps.find((item) => item.settleAt === scene.story.poster)?.id
    const label = step || (poster ? poster + ' (poster)' : 'Static')
    return {
      ...current,
      scene,
      layout,
      label,
      exportLine: repeated ? view.fence.line : undefined,
      connected: root.views.length > 1,
      child: view !== root.views[0] && view.id !== root.views[0].id,
    }
  }

  // Safari needs the clipboard write in the click itself. Only enable copying once this place is ready.
  async function prepareLink({ view, scene, step }) {
    if (!draft.diagrams || (draft.link?.view === view && draft.link.step === step)) return
    const doc = draft.article.document
    const index = doc.blocks.findIndex((block) => block.range.start === view.fence.start)
    const fence = fenceInLink(doc, index)
    const path = spelledPath(scene.path)
    const link = { view, step }
    draft.link = link
    link.encoded = await encodeLink(draft.diagrams, { fence, view: path, step })
    if (draft?.link === link && !destroyed) actions()
  }

  function actions() {
    const current = selected()
    parts.update(draft, current, pending)
    const invalid = pending || !draft?.report?.valid || !!draft?.error
    for (const control of [ui.svg, ui.choose, ui.copy, ui.edit, ui.single, ui.explain]) control.disabled = !current
    if (current && !onSave) void prepareLink(current)
    ui.link.disabled = !current || (!onSave && !draft.link?.encoded)
    ui.apply.disabled = invalid || applying || !draft?.target
    if (!onSave) ui.save.disabled = !draft?.raw
    ui.apply.hidden = ui.cancel.hidden = !draft?.target
    ui.save.hidden = !!draft?.target
    ui.jump.disabled = !!pending
    if (pending) return
    ui.edit.hidden = !!onSave || !!draft?.target || !(current?.connected || draft?.article?.roots.length > 1)
    ui.single.hidden = !current?.connected
    ui.single.textContent = current?.child ? 'Copy view · Requires parent views' : 'Copy this view'
    ui.copyLabel.textContent = current?.connected ? 'Copy system' : 'Copy Markdown'
    if (current) {
      const { scene, layout, label, exportLine } = current
      const line = exportLine && 'line ' + exportLine
      ui.still.textContent = [spelledPath(scene.path), line, label, mode, layout].filter(Boolean).join(' · ')
    } else if (!pending) ui.still.textContent = invalid ? 'Resolve errors to export' : 'No diagram selected'
  }

  async function render(version, target = draft.target) {
    const loaded = await loadCompiler()
    if (version !== sequence || destroyed) return
    if (!loaded.ok) {
      if (phone.matches || !ui.panel.hidden) pane(false)
      return finish(loaded)
    }
    const parsed = proposal(loaded.value, draft.raw, draft.target)
    if (parsed.ok) Object.assign(draft, parsed.value)
    let place = target && { path: target.path, blockIndex: target.index }
    if (draft.destination && parsed.ok) place = destinationIn(loaded.value, draft) ?? place
    let notice
    if (draft.opening && parsed.ok) {
      const doc = loaded.value.compileDocument(draft.source)
      if (!doc.ok) return finish(doc, loaded.value)
      const linked = linkedPlace(doc.value, draft.opening)
      place = linked.place
      notice = linked.notice
      draft.scrollToTarget = !!place
    }
    const previous = draft.report?.valid && !draft.target && reader.current()
    const result = parsed.ok
      ? await reader.update(draft.source, {
          documentId: 'draft-' + session,
          mode,
          ...palette.options,
          ...place,
        })
      : parsed
    if (version !== sequence || destroyed) return
    draft.opening = undefined
    // An invalid child drops out of the drawing. Remember its fence until the repair, even if Add
    // already finished opening it before the edit.
    if (previous && !draft.destination && previous.path !== previous.root.path &&
        result.ok && !result.value.report.valid && reader.current()?.path !== previous.path) {
      const index = draft.article.document.blocks.findIndex((block) => block.range.start === previous.view.fence.start)
      draft.destination = { index, path: previous.path }
    }
    finish(result, loaded.value)
    if (draft.report.valid || reader.current()?.path === draft.destination?.path) draft.destination = undefined
    if (notice) announce(notice)
  }

  function finish(result, compiler) {
    pending = false
    draft.compiler = compiler
    draft.article = result.value
    draft.error = result.ok
      ? null
      : {
          version: 1,
          status: 'invalid',
          valid: false,
          diagnostics: result.diagnostics.map(({ cause, ...item }) => item),
        }
    const report = draft.error ?? scopeReport(draft.article, draft.target, compiler)
    draft.report = report
    const valid = report.valid
    // An error outside the view being edited still leaves the whole document unfit to share.
    draft.diagrams = !onSave && result.ok && draft.article.report.valid && diagramsOf(draft.article.document)
    draft.link = undefined
    if (!result.ok) {
      ui.article.hidden = true
      reader.current()?.player?.pause()
    } else ui.article.hidden = false
    contents()
    ui.status.textContent = valid
      ? report.status === 'none'
        ? 'Markdown only'
        : 'Up to date'
      : 'Check source'
    ui.status.dataset.state = valid ? 'ready' : 'error'
    ui.kind.textContent = draft.target ? 'View' : (draft.kind ?? 'Markdown')
    diagnostics(ui, draft, { copy, jump, repair, compiler })
    // The errors are listed with the source.
    if (!valid) showSource(true)
    canvas.apply()
    actions()
    onDrawn?.()
    scrollToTarget()
  }

  function contents() {
    ui.jump.replaceChildren()
    ui.jump.hidden = !!draft.target || !draft.article || draft.article.roots.length < 2
    if (!ui.jump.hidden) {
      const entries = [...ui.article.querySelectorAll('[data-relay-block],h1,h2,h3,h4,h5,h6')].filter(
        (el) => !el.parentElement.closest('[data-relay-block]'),
      )
      ui.jump.add(new Option('Contents', ''))
      for (const [index, element] of entries.entries()) {
        const root = draft.article.roots[element.dataset.relayBlock]
        const label = root
          ? 'Line ' + root.views[0].range.line + ' · ' + (root.views[0].scene.title || spelledPath(root.path))
          : element.textContent
        ui.jump.add(new Option(label, index))
      }
      ui.jump.onchange = () => {
        const el = entries[ui.jump.value]
        if (!el) return
        el.tabIndex = -1
        el.focus({ preventScroll: true })
        el.scrollIntoView({ block: 'start' })
        ui.jump.value = ''
      }
    }
  }

  function scrollToTarget() {
    if (!draft?.scrollToTarget || !draft.article || !ui.article.clientWidth) return
    const current = reader.current()
    if (!current) return
    current.element.scrollIntoView({ block: 'start' })
    draft.scrollToTarget = false
  }

  function cancelPending() {
    sequence++
    clearTimeout(timer)
    if (pending) reader.cancelPending()
    pending = false
  }

  function schedule(immediate, target) {
    cancelPending()
    const version = sequence
    pending = true
    ui.status.textContent = 'Updating…'
    ui.status.dataset.state = 'busy'
    actions()
    if (immediate) return render(version, target)
    timer = setTimeout(() => render(version, target), 155)
  }

  function change(target) {
    ui.notice.hidden = true
    draft.opening = undefined
    draft.raw = preserveLines(draft.raw, input.value)
    highlight(ui)
    sync()
    position()
    // It outlives this redraw, which the next keystroke can replace.
    if (target) draft.destination = target
    schedule(false)
    onChange?.()
  }
  input.oninput = () => { if (!parts.writing) change() }
  input.onscroll = sync
  input.onselect = input.onkeyup = input.onclick = position
  input.onpaste = (event) => {
    const text = event.clipboardData?.getData('text/plain')
    if (text && input.selectionStart === 0 && input.selectionEnd === input.value.length) {
      // The browser normalizes newlines before input. Capture the original clipboard bytes first.
      draft.raw = text
      if (!draft.target) session++
    }
  }
  function start(raw, target, opening) {
    draft = { raw, target, opening, scrollToTarget: !!target }
    input.value = raw
    input.setSelectionRange(0, 0)
    input.scrollTop = input.scrollLeft = 0
    ui.issues.hidden = true
    ui.notice.hidden = true
    highlight(ui)
    position()
    sync()
    showSource(!!target || !view.sourceHidden)
    if (phone.matches || !ui.panel.hidden) pane(phone.matches && !target)
    if (target) input.focus({ preventScroll: true })
    return schedule(true)
  }
  function open(request) {
    const target = request.blockIndex == null ? undefined : scope(request.document, request.blockIndex, request.path)
    if (request.blockIndex != null && !target) {
      announce('This block is unavailable. Reopen the current source.')
      return false
    }
    session++
    host = { ...request, original: target?.body ?? request.markdown }
    saved = null
    ui.canvas.scrollTop = 0
    const opening = !target && (request.fence || request.path || request.step) && request
    return start(host.original, target, opening)
  }

  ui.edit.onclick = () => {
    const selectedView = selected()
    if (!selectedView) return
    const { article } = draft
    const index = article.document.blocks.findIndex((b) => b.range.start === selectedView.view.fence.start)
    const target = scope(article.document, index, selectedView.scene.path)
    if (!target) return announce('Unable to isolate this view. Edit the whole document.')
    saved = {
      raw: draft.raw,
      prefix: draft.prefix.length,
      suffix: draft.source.length - draft.prefix.length - draft.raw.length,
      selection: [input.selectionStart, input.selectionEnd],
      scroll: input.scrollTop,
    }
    start(target.body, target)
    input.focus()
  }
  function restore(raw) {
    const { selection, scroll } = saved
    saved = null
    start(raw)
    input.setSelectionRange(...selection)
    input.scrollTop = scroll
  }
  ui.cancel.onclick = () => {
    if (draft.raw !== draft.target.body && !confirm('Discard changes to this view?')) return
    if (saved) return restore(saved.raw)
    onCancel()
  }
  ui.apply.onclick = async () => {
    if (ui.apply.disabled) return
    if (saved) return restore(draft.source.slice(saved.prefix, draft.source.length - saved.suffix))
    applying = true
    const version = sequence
    input.readOnly = true
    ui.cancel.disabled = true
    actions()
    try {
      const { documentId, revision, blockIndex } = host
      const accepted = await onApply({ markdown: draft.source, documentId, revision, blockIndex })
      if (version !== sequence) return
      if (accepted) host.original = draft.raw
      else announce('This document changed. Return to Read and reopen the current block.')
    } finally {
      applying = false
      input.readOnly = false
      ui.cancel.disabled = false
      actions()
    }
  }

  ui.copy.onclick = () => {
    const current = selected()
    copy(copyText(draft.compiler, draft.article, current, current.connected))
  }
  ui.link.onclick = () => {
    if (onSave) {
      const { view, scene } = selected()
      const parsed = draft.article.document.roots.flatMap((root) => root.views)
        .find((item) => item.range.start === view.range.start && item.path === scene.path)
      const path = parsed?.pathRange ? ' ' + spelledPath(scene.path) : ''
      return copy(host.name + ':' + view.range.line + path)
    }
    const { encoded: link, view, step } = draft.link
    if (!link.ok) return announce(link.diagnostics[0].message)
    const address = location.href.split(/[?#]/)[0] + '#' + link.value
    const long = address.length > LONG_LINK ? ' Some chat apps cut long links.' : ''
    const title = view.scene.title || (view.scene.path === 'diagram' ? '' : spelledPath(view.scene.path))
    const { document, skipped } = draft.article
    // A fence that another renderer can draw may still travel in the link.
    const omitted = skipped.filter(({ block }) => !fenceInLink(document, block - 1))
    copyClipboard(ui, address, announce, linkNotice(title, step, document.blocks.length, omitted) + long)
  }
  ui.single.onclick = () => copy(copyText(draft.compiler, draft.article, selected(), false))
  function markdownToSave() {
    if (pending || !draft.report?.valid) return draft.raw
    const current = selected()
    return draft.prefix && current ? copyText(draft.compiler, draft.article, current, false) : draft.source
  }
  ui.save.onclick = onSave ?? (() => download(markdownToSave(), 'text/markdown;charset=utf-8', 'relay.md', announce))
  function exportStill(explain, chosen) {
    const { scene, step, label, ...current } = selected()
    const layout = chosen ?? current.layout
    const result = renderSvg(scene, { layout, mode, step })
    if (!result.ok) return announce(result.diagnostics[0].message)
    if (explain) {
      const xml = new DOMParser().parseFromString(result.value, 'image/svg+xml')
      const selectedOutcome = [spelledPath(scene.path), label, xml.querySelector('desc')?.textContent].filter(Boolean)
      const ordered = scene.transcript.map((item, i) =>
        [`${i + 1}. ${item.caption}`, ...item.events, item.outcome].join('\n'),
      )
      return copy([...selectedOutcome, ...ordered].join('\n\n'))
    }
    const path = (scene.path || 'diagram') + (current.exportLine ? '-line-' + current.exportLine : '')
    const filename = [path, step || 'poster', mode, layout].join('-') + '.svg'
    download(result.value, 'image/svg+xml', filename, announce)
  }
  ui.svg.onclick = () => exportStill(false)
  const downloads = [[ui.svgDesktop, ['wide']], [ui.svgPhone, ['compact']], [ui.svgBoth, ['wide', 'compact']]]
  for (const [item, layouts] of downloads)
    item.onclick = () => {
      ui.menu.hidePopover()
      for (const layout of layouts) exportStill(false, layout)
      if (layouts.length > 1) announce('Two downloads requested')
    }
  ui.menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return
    const { scene, step } = selected()
    for (const [item, [layout, other]] of downloads) {
      if (other) continue
      const [, width, height] = /^<svg [^>]*? width="([\d.]+)" height="([\d.]+)"/
        .exec(renderSvg(scene, { layout, mode, step }).value ?? '') ?? []
      item.querySelector('small').textContent = width ? Math.ceil(width) + ' × ' + Math.ceil(height) : ''
    }
    const { right, bottom } = ui.choose.getBoundingClientRect()
    ui.menu.style.top = bottom + 6 + 'px'
    ui.menu.style.right = document.documentElement.clientWidth - right + 'px'
  })
  ui.explain.onclick = () => exportStill(true)
  ui.article.addEventListener('relay-change', actions)
  const redraw = () =>
    queueMicrotask(() => {
      if (!destroyed) actions()
    })
  ui.article.addEventListener('relay-draw', redraw, true)
  const resize = new ResizeObserver(actions)
  resize.observe(ui.article)
  return {
    open,
    text: () => draft.raw,
    copySource: () => copy(draft.raw),
    markSaved(markdown = draft.raw) {
      host.original = markdown
    },
    saveState(disabled, saving) {
      ui.save.disabled = disabled
      ui.save.textContent = saving ? 'Saving…' : 'Save'
    },
    replace(markdown) {
      const { scrollTop, scrollLeft, selectionStart } = input
      const before = input.value.slice(0, selectionStart).split('\n')
      const lines = normalize(markdown).split('\n')
      const line = Math.min(before.length, lines.length) - 1
      const column = Math.min(before.at(-1).length, lines[line].length)
      const offset = lines.slice(0, line).reduce((n, row) => n + row.length + 1, column)
      host.original = draft.raw = markdown
      input.value = markdown
      input.setSelectionRange(offset, offset)
      input.scrollTo(scrollLeft, scrollTop)
      highlight(ui)
      position()
      sync()
      return schedule(true)
    },
    close() {
      cancelPending()
      draft = host = undefined
    },
    dirty: () =>
      !!draft &&
      ((saved?.raw ?? draft.raw) !== host.original || (!!saved && draft.raw !== draft.target.body)),
    setMode(next) {
      mode = next
      palette.setMode(next)
      // Recoloring keeps the visible view. Unfinished work still has to reach the edited one.
      if (draft) return schedule(true, pending ? draft.target : null)
    },
    destroy() {
      destroyed = true
      cancelPending()
      clearTimeout(toast)
      resize.disconnect()
      parts.destroy()
      canvas.destroy()
      ui.article.removeEventListener('relay-draw', redraw, true)
      ui.article.removeEventListener('relay-change', actions)
      reader.destroy()
      container.replaceChildren()
    },
  }
}
