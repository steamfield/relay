/** Keep the parts panel on the drawing in use and send its edits through the source editor. */
import { insert, undoWhileHidden } from './native-edit.mjs'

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

// A one-line field can't hold a line break, so it shows the tag an author would write.
const shownName = (label) => label.replaceAll('\n', '<br/>')
const namedBy = (field) => field.value.trim().replace(/<br\s*\/?>/gi, '\n')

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
  const events = new AbortController()
  let edits, draft, current, shown, writing = false

  function choose(id) {
    const item = shown.choices.find((choice) => choice.id === id)
    if (!item) return
    part.value = id
    name.value = shownName(item.label)
    // Once a person is picking what to move, looking at another part mustn't undo it.
    if (!move.open) for (const box of choices.querySelectorAll('input')) box.checked = box.value === id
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
    // A view draws its neighbors too, and a person came to edit its own parts.
    const selected = next.choices.find((item) => item.id === previous?.id) ??
      next.choices.find((item) => !item.outside) ?? next.choices[0]
    const keep = previous && previous.id === selected.id && previous.label === selected.label
    const typed = keep && name.value
    const checked = keep && new Set([...choices.querySelectorAll(':checked')].map((box) => box.value))
    part.replaceChildren(...next.choices.map(({ label, id }) => new Option(label, id)))
    move.hidden = !!next.view.type
    choices.replaceChildren(...next.choices.map(checkbox))
    if (!keep) move.open = false
    choose(selected.id)
    if (keep) {
      name.value = typed
      for (const box of choices.querySelectorAll('input')) box.checked = checked.has(box.value)
    } else into.value = ''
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
  function pick(id) {
    choose(id)
    const box = [...choices.querySelectorAll('input')].find(({ value }) => value === id)
    if (box && move.open) box.checked = true
  }
  const isInUse = (target) => shown && !tools.hidden && current?.element.contains(target)
  article.addEventListener('click', ({ target }) => {
    const hit = isInUse(target) && target.closest('[data-node],[data-group]')
    if (hit) pick(hit.dataset.node ?? hit.dataset.group)
  }, { signal: events.signal })
  // The arrow keys follow a link to another part.
  article.addEventListener('keyup', ({ target, key }) => {
    const id = isInUse(target) && target.closest('.relay-map')?.dataset.trace
    if (id && id !== part.value && (key.startsWith('Arrow') || key === 'Enter')) choose(id)
  }, { signal: events.signal })
  undoWhileHidden(input, events.signal)

  tools.onsubmit = (event) => {
    event.preventDefault()
    if (!shown || !current || tools.hidden || !event.submitter) return
    const action = event.submitter.value
    const label = namedBy(action === 'move' ? into : name)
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
      events.abort()
    },
  }
}
