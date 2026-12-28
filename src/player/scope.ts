/** Keeps the whole map of a phone in sight when a figure is drawn again. */
const pressed = '[aria-pressed=true]'
const toggleOf = (figure: HTMLElement) => figure.querySelector<HTMLButtonElement>('.relay-scope')

/**
 * Whether the reader chose the whole map over the parts of one step.
 *
 * @param before - What they chose earlier. A still has no button to ask, so there it stays.
 */
export const isFull = (figure: HTMLElement, before = false) => toggleOf(figure)?.matches(pressed) ?? before

/** Shows the whole map, when the figure has the button for it now. */
export function showFull(figure: HTMLElement) {
  const toggle = toggleOf(figure)
  if (toggle && !toggle.hidden && !toggle.matches(pressed)) toggle.click()
}
