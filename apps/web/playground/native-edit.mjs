/** Changes the source editor through the browser's own editing, so that its Undo knows every change. */

const isHidden = (input) => !input.getClientRects().length

/** Runs `edit` with the editor focused. A browser edits only text that is rendered, so a hidden pane shows meanwhile. */
function inEditor(input, edit) {
  const focus = document.activeElement
  const { scrollLeft, scrollTop } = input
  const pane = input.closest('.pg-edit')
  const hidden = isHidden(input)
  if (hidden) pane.classList.add('pg-writing')
  try {
    input.focus({ preventScroll: true })
    edit()
    if (!hidden) return
    input.scrollTo(scrollLeft, scrollTop)
    focus?.focus({ preventScroll: true })
  } finally {
    pane.classList.remove('pg-writing')
  }
}

/** Replaces one span as a single step to undo. With a `selection`, a visible editor keeps the focus and shows it. */
export function insert(input, { start, end, text, selection }) {
  const focus = document.activeElement
  const { scrollLeft, scrollTop } = input
  const stays = selection && !isHidden(input)
  inEditor(input, () => {
    input.setSelectionRange(start, end)
    if (!document.execCommand('insertText', false, text)) input.setRangeText(text, start, end, 'end')
    if (selection) input.setSelectionRange(...selection)
  })
  if (stays) {
    const line = input.value.slice(0, selection[0]).split('\n').length
    input.scrollTop = (line - 3) * parseFloat(getComputedStyle(input).lineHeight)
  } else {
    input.scrollTo(scrollLeft, scrollTop)
    focus?.focus({ preventScroll: true })
  }
}

const editable = 'input:not([type=checkbox]),textarea,[contenteditable]'

/**
 * Lets Undo and Redo reach the editor while its pane is hidden. On its own, a browser would drop the step.
 * A field someone is typing in keeps its own Undo, unless `isUntouched` says it still holds what it was given.
 */
export function undoWhileHidden(input, isUntouched, signal) {
  document.addEventListener('keydown', (event) => {
    const { target } = event
    if (event.defaultPrevented || !(event.metaKey || event.ctrlKey) || event.altKey || !isHidden(input)) return
    const key = event.key.toLowerCase()
    if (key !== 'z' && !(key === 'y' && event.ctrlKey)) return
    if (document.querySelector('dialog[open]') || (target.matches(editable) && !isUntouched(target))) return
    event.preventDefault()
    inEditor(input, () => document.execCommand(key === 'y' || event.shiftKey ? 'redo' : 'undo'))
  }, { signal })
}
