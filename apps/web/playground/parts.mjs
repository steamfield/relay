/** Keep the parts panel on the drawing in use and send its edits through the source editor. */
const fields = `
  <fieldset>
    <div class="pg-tools">
      <label>Part<select name="part"></select></label>
      <form>
        <label>Name<input name="label"></label>
        <button value="rename">Rename</button>
      </form>
      <form>
        <label>Add a diagram inside<select name="type">
          <option value="flowchart">Flowchart</option>
          <option value="sequence">Sequence diagram</option>
          <option value="state">State diagram</option>
          <option value="er">ER diagram</option>
          <option value="class">Class diagram</option>
        </select></label>
        <button value="add">Add</button>
      </form>
    </div>
    <details>
      <summary>Move into its own diagram</summary>
      <div class="pg-choices"></div>
      <form>
        <label>Name of the new part<input name="into"></label>
        <button value="move">Move</button>
      </form>
    </details>
  </fieldset>
  <div role="status"></div>`

function checkbox({ id, label }) {
  const field = document.createElement('label')
  const tick = document.createElement('input')
  tick.type = 'checkbox'
  tick.value = id
  field.append(tick, label)
  return field
}

function insert(input, { start, end, text, selection }) {
  const focus = document.activeElement
  const { scrollLeft, scrollTop } = input
  const editor = input.closest('.pg-edit')
  const hidden = !input.getClientRects().length
  // A native undo step needs a rendered textarea, even when only the preview is showing.
  if (hidden) editor.classList.add('pg-writing')
  try {
    input.focus({ preventScroll: true })
    input.setSelectionRange(start, end)
    if (!document.execCommand('insertText', false, text))
      input.setRangeText(text, start, end, 'end')
    if (selection) input.setSelectionRange(...selection)
    if (!hidden && selection) {
      const line = input.value.slice(0, selection[0]).split('\n').length
      input.scrollTop = (line - 3) * parseFloat(getComputedStyle(input).lineHeight)
    } else {
      input.scrollTo(scrollLeft, scrollTop)
      focus.focus({ preventScroll: true })
    }
  } finally {
    editor.classList.remove('pg-writing')
  }
}

/** Mount the controls shared by Playground and the local file preview. */
export function mountParts({ input, article, parts: toggle, tools }, change) {
  tools.innerHTML = fields
  const fieldset = tools.querySelector('fieldset')
  const part = tools.querySelector('[name=part]')
  const name = tools.querySelector('[name=label]')
  const type = tools.querySelector('[name=type]')
  const into = tools.querySelector('[name=into]')
  const move = tools.querySelector('details')
  const choices = tools.querySelector('.pg-choices')
  const notice = tools.querySelector('[role=status]')
  let edits, draft, current, shown, writing = false

  function choose(id) {
    const item = shown.choices.find((choice) => choice.id === id)
    if (!item) return
    part.value = id
    name.value = item.label
    for (const box of choices.querySelectorAll('input')) box.checked = box.value === id
    notice.textContent = ''
  }

  function follow() {
    if (!current || tools.hidden || !edits) return
    const doc = draft.article.document
    if (shown?.doc === doc && shown.view.fence.start === current.view.fence.start &&
        shown.view.path === current.scene.path) return
    const next = edits.partsOf(doc, current)
    fieldset.hidden = !next
    if (!next) {
      shown = undefined
      notice.textContent = 'This diagram has no parts to edit.'
      return
    }
    const same = shown?.root === next.root && shown.view.path === next.view.path
    const previous = same && shown.choices.find((item) => item.id === part.value)
    shown = next
    const selected = next.choices.find((item) => item.id === previous?.id) ?? next.choices[0]
    const keep = previous && previous.id === selected.id && previous.label === selected.label
    const typed = keep && name.value
    const checked = keep && new Set([...choices.querySelectorAll(':checked')].map((box) => box.value))
    part.replaceChildren(...next.choices.map(({ label, id }) => new Option(label, id)))
    move.hidden = !!next.view.type
    choices.replaceChildren(...next.choices.map(checkbox))
    choose(selected.id)
    if (keep) {
      name.value = typed
      for (const box of choices.querySelectorAll('input')) box.checked = checked.has(box.value)
    } else {
      move.open = false
      into.value = ''
    }
  }

  function update(next, selected, pending) {
    if (draft !== next) shown = undefined
    draft = next
    current = selected
    toggle.hidden = !!draft?.target
    toggle.disabled = !current || !!draft?.target
    tools.hidden = toggle.hidden || toggle.ariaExpanded !== 'true'
    // Native disabling drops focus from the button that just submitted the edit.
    fieldset.disabled = !current && !(pending && tools.contains(document.activeElement))
    fieldset.setAttribute('aria-disabled', String(!current))
    follow()
  }

  toggle.onclick = async () => {
    toggle.ariaExpanded = String(tools.hidden)
    tools.hidden = !tools.hidden
    if (tools.hidden) return
    if (!edits) {
      fieldset.hidden = true
      try {
        edits = await import('./parts-edit.mjs')
      } catch (cause) {
        notice.textContent = 'Could not load the parts editor. Close it and try again.'
        console.error(cause)
        return
      }
    }
    follow()
    if (document.activeElement === toggle) part.focus()
  }

  part.onchange = () => choose(part.value)
  function pick(event) {
    if (!shown || tools.hidden || !current?.element.contains(event.target)) return
    const hit = event.target.closest('[data-node],[data-group]')
    if (hit) choose(hit.dataset.node ?? hit.dataset.group)
  }
  article.addEventListener('click', pick)

  tools.onsubmit = (event) => {
    event.preventDefault()
    if (!shown || !current || tools.hidden || !event.submitter) return
    const action = event.submitter.value
    const label = (action === 'move' ? into : name).value.trim()
    const parts = [...choices.querySelectorAll(':checked')].map((box) => box.value)
    const edit = edits.editParts(shown, { action, id: part.value, label, type: type.value, parts })
    if (!edit.ok) {
      const { message, repair } = edit.diagnostics[0]
      notice.textContent = message + ' ' + repair
      notice.scrollIntoView({ block: 'nearest' })
      return
    }
    notice.textContent = ''
    const span = edits.replacement(draft, edit.value)
    if (!span) return
    writing = true
    try {
      insert(input, span)
    } finally {
      writing = false
    }
    const index = shown.blockIndex + (action === 'add' ? 1 : 0)
    const path = action === 'add' ? edit.value.view : shown.view.path
    change({ index, path })
  }

  return {
    update,
    get writing() { return writing },
    destroy() {
      current = shown = draft = undefined
      article.removeEventListener('click', pick)
    },
  }
}
