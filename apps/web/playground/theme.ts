/** The theme picked in the Colors panel: its name, where it's kept, and the font it needs. */
import { themes, type ThemeName } from '../../../dist/theme/themes.js'

const storageKey = 'relay.playground.theme'
const names: Record<ThemeName, string> = {
  switchboard: 'Switchboard', press: 'Press', blueprint: 'Blueprint', transit: 'Transit', blocks: 'Blocks',
}
const isTheme = (name: unknown): name is ThemeName => typeof name === 'string' && Object.hasOwn(themes, name)

/** Without the saved theme the panel starts from Relay's own look, and `notice` says why. */
function load(notice: HTMLElement): ThemeName {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === null) return 'switchboard'
    if (isTheme(saved)) return saved
    notice.textContent = 'The saved theme no longer exists. Pick another one.'
  } catch {
    notice.textContent = 'Storage is off. Copy your theme and colors before you leave.'
  }
  return 'switchboard'
}

function save(name: ThemeName, notice: HTMLElement) {
  try {
    if (name === 'switchboard') localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, name)
    notice.textContent = ''
  } catch {
    notice.textContent = 'The theme could not be saved. Copy it before you leave.'
  }
}

/** Adds the stylesheet of a theme's font, which stands beside this script. Without it the system font is used. */
function loadFont(name: ThemeName) {
  const { font } = themes[name].look
  if (font === 'system' || document.querySelector(`link[data-font=${font}]`)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.dataset.font = font
  link.href = new URL(`./${font}.css`, import.meta.url).href
  document.head.append(link)
}

type Setup = {
  /** The theme the page was opened with. It goes before the saved one. */
  given?: string
  notice: HTMLElement
  change: () => void
}

/** Puts the list of themes in a row and keeps the choice in this browser. */
export function mountTheme(row: HTMLElement, { given, notice, change }: Setup) {
  row.innerHTML = '<label for="theme-name">Theme</label><select id="theme-name"></select>'
  const list = row.querySelector('select')!
  for (const [name, label] of Object.entries(names)) list.add(new Option(label, name))
  list.value = isTheme(given) ? given : load(notice)
  const current = () => list.value as ThemeName
  loadFont(current())
  list.onchange = () => {
    save(current(), notice)
    loadFont(current())
    change()
  }
  return {
    get name() {
      return current()
    },
  }
}
