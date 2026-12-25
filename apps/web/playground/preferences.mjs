/** Remembers how the preview was set up. A browser that refuses storage starts from the defaults each time. */
const storageKey = 'relay-playground-view'
const sizes = ['auto', 'desktop', 'phone']

export function loadView() {
  try {
    const { size, sourceHidden } = JSON.parse(localStorage.getItem(storageKey)) ?? {}
    return { size: sizes.includes(size) ? size : 'auto', sourceHidden: sourceHidden === true }
  } catch {
    return { size: 'auto', sourceHidden: false }
  }
}

export function saveView(view) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(view))
  } catch {
    // The setting still holds until the page closes.
  }
}
