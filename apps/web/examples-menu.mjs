/** The menu of examples. It works like the list of a native select: arrow keys, Home, End and typing a name. */

/** How long the letters typed so far count as one word, in milliseconds. */
const TYPING = 700
/** Between the menu and its button, and the edge of the window, in pixels. */
const GAP = 6

/**
 * Fills `menu` and connects it to `button`, which opens it as its popover.
 *
 * @param {HTMLElement} button
 * @param {HTMLElement} menu
 * @param {Record<string, string>} titles Each example's title by its key. What follows a ` · ` is a description.
 * @param {(key: string) => void} choose Called once the menu has closed.
 */
export function mountExamplesMenu(button, menu, titles, choose) {
  for (const [key, title] of Object.entries(titles)) {
    const [name, description] = title.split(' · ')
    const item = document.createElement('button')
    item.type = 'button'
    item.role = 'menuitem'
    item.tabIndex = -1
    item.value = key
    item.append(name)
    if (description) {
      const words = document.createElement('small')
      words.textContent = description
      item.append(' ', words)
    }
    item.onclick = () => {
      menu.hidePopover()
      choose(key)
    }
    menu.append(item)
  }
  const items = [...menu.children]
  let typed = ''
  let typing

  /** Moves to the next name that starts with the letters typed. One letter again goes on to the one after. */
  function find(letter) {
    clearTimeout(typing)
    typing = setTimeout(() => (typed = ''), TYPING)
    typed += letter.toLowerCase()
    const again = [...typed].every((one) => one === typed[0])
    const start = items.indexOf(document.activeElement) + (again ? 1 : 0)
    const word = again ? typed[0] : typed
    const ordered = [...items.slice(start), ...items.slice(0, start)]
    ordered.find((item) => item.textContent.toLowerCase().startsWith(word))?.focus()
  }

  // The browser moves the focus here as the menu opens.
  items[0].autofocus = true

  /** Puts the menu under its button, inside the window. */
  function place() {
    menu.style.display = 'block'
    const width = menu.offsetWidth
    menu.style.display = ''
    const { left, bottom } = button.getBoundingClientRect()
    menu.style.top = bottom + GAP + 'px'
    menu.style.left = Math.max(GAP, Math.min(left, document.documentElement.clientWidth - width - GAP)) + 'px'
  }

  menu.addEventListener('beforetoggle', ({ newState }) => {
    typed = ''
    if (newState === 'open') place()
  })
  addEventListener('resize', () => {
    if (menu.matches(':popover-open')) place()
  })
  menu.addEventListener('keydown', (event) => {
    const { key } = event
    const at = items.indexOf(document.activeElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[key]
    if (to !== undefined) items.at(to % items.length).focus()
    // The button has the focus again before the browser moves it on.
    else if (key === 'Tab') return menu.hidePopover()
    else if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) find(key)
    else return
    event.preventDefault()
  })
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown') return
    event.preventDefault()
    menu.showPopover()
  })
}
