/** Keep the parts panel on the drawing in use and send its edits through the source editor. */
import { insert, undoWhileHidden } from './native-edit.mjs'
import { editorRange } from './source.mjs'
import { button } from './ui.mjs'

const fields = `
  <fieldset>
    <div class="pg-tools">
      <label>Part<select name="part"></select></label>
      <form>
        <label>Name<input name="label"></label>
        <button value="rename">Rename</button>
      </form>
      <form>
        <label data-new>Add a diagram inside<select name="type">
          <option value="flowchart">Flowchart</option>
          <option value="sequence">Sequence diagram</option>
          <option value="state">State diagram</option>
          <option value="er">ER diagram</option>
          <option value="class">Class diagram</option>
        </select></label>
        <button value="add">Add</button>
        <button value="open" hidden>Open its diagram</button>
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

/**
 * Mount the controls shared by Playground and the local file preview. `change` redraws after an edit, and
 * `show` selects a range in the source.
 */
export function mountParts({ input, article, parts: toggle, tools }, { change, show }) {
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
  // What someone has begun to move in each view, which a look inside another one mustn't lose.
  const moves = new Map()
  let edits, draft, current, shown, landing, given, writing = false
  // Ticks follow the chosen part until someone sets one by hand.
  let picked = false

  const boxes = () => [...choices.querySelectorAll('input')]
  const ticked = () => boxes().filter((box) => box.checked).map((box) => box.value)
  const unfinished = () => ({ open: move.open, into: into.value, picked, ids: ticked() })
  const place = ({ root, view }) => root + ' ' + view.path

  function say(message, range) {
    notice.replaceChildren(...(message ? [message] : []))
    notice.toggleAttribute('data-problem', !!range || range === null)
    const at = range && editorRange(draft, range)
    if (at) notice.append(' ', button('Show line ' + input.value.slice(0, at.start).split('\n').length, () => show(at)))
  }

  /** Marks a part in the drawing. One that hasn't loaded its connections yet reads the mark when it does. */
  function mark(id) {
    const map = current.element.querySelector('.relay-map')
    if ('tracing' in map.dataset) map.dispatchEvent(new CustomEvent('relay-select', { detail: id }))
    else if (!current.scene.story) map.dataset.trace = id
  }

  function choose(id) {
    const item = shown.choices.find((choice) => choice.id === id)
    if (!item) return
    part.value = id
    name.value = given = shownName(item.label)
    if (!picked) for (const box of boxes()) box.checked = box.value === id
    tools.querySelector('[data-new]').hidden = tools.querySelector('[value=add]').hidden = !!item.inside
    tools.querySelector('[value=open]').hidden = !item.inside
    say('')
  }

  function follow() {
    if (!current || tools.hidden || !edits) return
    const doc = draft.article.document
    if (shown?.doc === doc && shown.view.fence.start === current.view.fence.start &&
        shown.view.path === current.scene.path) return
    const next = edits.partsOf(doc, current)
    fieldset.hidden = !next
    if (!next) {
      leave()
      shown = undefined
      say('This diagram has no parts to edit.')
      return
    }
    const same = shown?.root === next.root && shown.view.path === next.view.path
    if (!same) leave()
    const previous = same && shown.choices.find((item) => item.id === part.value)
    shown = next
    // A view draws its neighbors too, and a person came to edit its own parts.
    const selected = next.choices.find((item) => item.id === previous?.id) ??
      next.choices.find((item) => !item.outside) ?? next.choices[0]
    const keep = previous && previous.id === selected.id && previous.label === selected.label
    const typed = keep && name.value
    const begun = same ? unfinished() : moves.get(place(next))
    part.replaceChildren(...next.choices.map(({ label, id }) => new Option(label, id)))
    move.hidden = !!next.view.type
    choices.replaceChildren(...next.choices.map(checkbox))
    move.open = !!begun?.open
    into.value = begun?.into ?? ''
    picked = !!begun?.picked
    if (picked) for (const box of boxes()) box.checked = begun.ids.includes(box.value)
    choose(selected.id)
    if (keep) name.value = typed
    land()
  }

  function leave() {
    if (shown) moves.set(place(shown), unfinished())
  }

  /** Shows what a move made: the new part, in sight and chosen, and what became of the links. */
  function land() {
    if (!landing || landing.path !== shown.view.path || !shown.choices.some(({ id }) => id === landing.id)) return
    const { id, message, focused } = landing
    landing = undefined
    choose(id)
    say(message)
    mark(id)
    const drawn = [...current.element.querySelectorAll(`[data-node="${CSS.escape(id)}"]`)]
    drawn.find((item) => item.getClientRects().length)?.scrollIntoView({ block: 'center', inline: 'nearest' })
    if (focused) part.focus({ preventScroll: true })
  }

  function update(next, selected, pending) {
    if (draft !== next) {
      shown = landing = undefined
      moves.clear()
    }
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
        say('Could not load the parts editor. Close it and try again.', null)
        console.error(cause)
        return
      }
    }
    follow()
    const selected = current?.element.querySelector('.relay-map')?.dataset.trace
    if (shown && selected) choose(selected)
    if (document.activeElement === toggle) part.focus()
  }

  part.onchange = () => {
    choose(part.value)
    mark(part.value)
  }
  choices.onchange = () => (picked = true)
  const isInUse = (target) => shown && !tools.hidden && current?.element.contains(target)
  article.addEventListener('click', ({ target }) => {
    const hit = isInUse(target) && target.closest('[data-node],[data-group]')
    if (hit) choose(hit.dataset.node ?? hit.dataset.group)
  }, { signal: events.signal })
  // The arrow keys follow a link to another part.
  article.addEventListener('relay-trace', ({ target, detail }) => {
    if (detail && detail !== part.value && isInUse(target)) choose(detail)
  }, { signal: events.signal })
  undoWhileHidden(input, (field) => field === name && name.value === given, events.signal)

  tools.onsubmit = (event) => {
    event.preventDefault()
    if (!shown || !current || tools.hidden || !event.submitter) return
    const action = event.submitter.value
    if (action === 'open') {
      current.element.querySelector(`.relay-enter[value="${CSS.escape(part.value)}"]`)?.click()
      return
    }
    // A name nobody changed keeps its exact text, even where that shows a tag.
    const item = shown.choices.find(({ id }) => id === part.value)
    const label = action === 'move' ? namedBy(into) : name.value === given ? item.label : namedBy(name)
    const parts = ticked()
    const edit = edits.editParts(shown, { action, id: part.value, label, type: type.value, parts })
    if (!edit.ok) {
      const { message, repair, range } = edit.diagnostics[0]
      say(message + ' ' + repair, range ?? null)
      notice.scrollIntoView({ block: 'nearest' })
      return
    }
    say('')
    const span = edits.replacement(draft, edit.value)
    if (!span) return
    if (edit.landing) {
      const parent = edit.value.view.slice(0, edit.value.view.lastIndexOf('.'))
      landing = { ...edit.landing, path: parent, focused: tools.contains(document.activeElement) }
      picked = move.open = false
      into.value = ''
    }
    writing = true
    try {
      insert(input, span)
    } finally {
      writing = false
    }
    const index = shown.blockIndex + (action === 'add' ? 1 : 0)
    const path = action === 'add' ? edit.value.view : (landing?.path ?? shown.view.path)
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
