/** Edit the theme and the two sets of diagram colors. Only complete, valid choices reach the reader or storage. */
import { finish, ownSwatches, type Colors, type Role } from '../../../dist/color/roles.js'
import { textRatio } from '../../../dist/color/derive.js'
import { contrast, readColor } from '../../../dist/color/value.js'
import type { Diagnostic } from '../../../dist/contract.js'
import { dark, light } from '../../../dist/color/ink.js'
import { readTheme } from '../../../dist/theme/read.js'
import { themes } from '../../../dist/theme/themes.js'
import { mountTheme } from './theme.ts'

type Mode = 'light' | 'dark'
type Swatch = 'red' | 'green'
type Field = Role | Swatch
const names: Record<Field, string> = {
  paper: 'Background', ink: 'Text', line: 'Links and outlines', action: 'Current step and focus',
  store: 'Keeps data', later: 'Background work', gateway: 'Routes traffic',
  waiting: 'Waiting', done: 'Done', failed: 'Failed', red: 'Red', green: 'Green',
}
const roles = Object.keys(names) as Field[]
const isSwatch = (role: Field): role is Swatch => Object.hasOwn(ownSwatches, role)
const storageKey = 'relay.playground.colors'

function load(notice: HTMLElement): Colors {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === null) return {}
    const colors = JSON.parse(saved)
    if (finish(colors).ok) return colors
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) {
      notice.textContent = 'Storage is off. Copy your theme and colors before you leave.'
      return {}
    }
  }
  notice.textContent = 'Saved colors could not be read. Pick colors again to replace them.'
  return {}
}

function save(colors: Colors, notice: HTMLElement) {
  try {
    if (Object.keys(colors).length) localStorage.setItem(storageKey, JSON.stringify(colors))
    else localStorage.removeItem(storageKey)
    notice.textContent = ''
  } catch {
    notice.textContent = 'Colors could not be saved. Copy them before you leave.'
  }
}

function field(role: Field, change: (role: Field, value: string) => void) {
  const row = document.createElement('div')
  row.className = 'pg-color'
  row.innerHTML = `
    <label for="color-${role}">${names[role]}</label>
    <input type="color" aria-label="Pick ${names[role]}" aria-describedby="hint-${role}">
    <input id="color-${role}" type="text" spellcheck="false" autocomplete="off"
      autocapitalize="off" aria-describedby="hint-${role}">
    <span>Relay</span><button aria-label="Reset ${names[role]}">Reset</button>
    <small id="hint-${role}" role="status"></small>`
  const picker = row.querySelector<HTMLInputElement>('[type=color]')!
  const text = row.querySelector<HTMLInputElement>('[type=text]')!
  const reset = row.querySelector('button')!
  const defaultLabel = row.querySelector('span')!
  const hint = row.querySelector('small')!
  text.onblur = () => {
    if (!text.value.trim()) text.value = picker.value
  }
  picker.oninput = () => change(role, picker.value)
  text.oninput = () => change(role, text.value)
  reset.onclick = () => {
    change(role, '')
    text.focus()
  }
  return { row, picker, text, reset, defaultLabel, hint, role }
}

function advice(warning?: Diagnostic) {
  if (!warning) return ''
  if (warning.code === 'W_COLORS') return 'Use Light to change waiting parts. Dark changes only words and marks.'
  const pair = warning.message.replace(/In \w+ mode, \w+ /, '').replace('on paper', 'on')
  return 'Hard to read. ' + pair + ' ' + warning.repair
}

function swatchAdvice(changed: boolean, fill: string, ink: string) {
  if (!changed || contrast(fill, ink) >= textRatio) return ''
  return 'Low contrast with the usual text. Relay changes the text color on this fill.'
}

function withColor(colors: Colors, mode: Mode, role: Field, value: string): Colors {
  const next = { ...colors }
  if (isSwatch(role)) {
    const swatches = { ...colors.swatches }
    const base = ownSwatches[role]
    const shade = { ...(swatches[role] ?? base), [mode]: value.trim() ? value : base[mode] }
    if (shade.light === base.light && shade.dark === base.dark) delete swatches[role]
    else swatches[role] = shade
    if (Object.keys(swatches).length) next.swatches = swatches
    else delete next.swatches
    return next
  }
  const choices = { ...colors[mode] }
  if (value.trim()) choices[role] = value
  else delete choices[role]
  if (Object.keys(choices).length) next[mode] = choices
  else delete next[mode]
  return next
}

type Setup = {
  /** The theme the page was opened with. */
  theme?: string
  copy: (text: string) => void
  redraw: () => void
  changeMode: () => void
}

/** Bind the Colors panel to the same light or dark mode as the preview. */
export function mountColors(panel: HTMLElement, mode: Mode, { theme: given, copy, redraw, changeMode }: Setup) {
  panel.innerHTML = `
    <div class="pg-bar">
      <div role="group" aria-label="Preview colors">
        <button value="light">Light</button><button value="dark">Dark</button>
      </div>
      <button class="pg-options">Copy as options</button>
    </div>
    <div class="pg-color pg-theme"></div>
    <div class="pg-fields"></div>
    <div class="pg-reset"><button>Relay’s colors</button><button hidden>Undo</button></div>
    <p role="status"></p><p role="status"></p>`
  const [day, night, copyOptions, reset, undo] = panel.querySelectorAll('button')
  const [message, notice] = panel.querySelectorAll('p')
  const fields = roles.map((role) => field(role, edit))
  panel.querySelector('.pg-fields')!.append(...fields.map(({ row }) => row))
  let colors = load(notice)
  const theme = mountTheme(panel.querySelector('.pg-theme')!, {
    given,
    notice,
    change() {
      show(true)
      redraw()
    },
  })
  let previous: Colors | undefined

  function show(replace = false) {
    const checked = readTheme(theme.name, colors)
    if (!checked.ok) return
    const { palette, warnings } = checked.value
    for (const button of [day, night]) button.ariaPressed = String(button.value === mode)
    const own = theme.name === 'switchboard'
    const themed = (themes[theme.name].colors as Colors)[mode]
    const base = { ...(mode === 'light' ? light : dark), ...themed }
    for (const { role, picker, text, reset, defaultLabel, hint } of fields) {
      const fallback = isSwatch(role) ? ownSwatches[role][mode] : base[role]
      const value = isSwatch(role) ? colors.swatches?.[role]?.[mode] : colors[mode]?.[role]
      const changed = value !== undefined && (!isSwatch(role) || value !== fallback)
      picker.value = value ? readColor(value, palette[mode].paper)! : fallback
      if (!replace && text.ariaInvalid === 'true') continue
      reset.hidden = !changed
      defaultLabel.hidden = changed
      defaultLabel.textContent = themed && Object.hasOwn(themed, role) ? 'Theme' : 'Relay'
      text.removeAttribute('aria-invalid')
      if (replace || document.activeElement !== text) text.value = value ?? picker.value
      hint.textContent = isSwatch(role)
        ? swatchAdvice(changed, picker.value, palette[mode].ink)
        : advice(warnings.find((item) => item.location === 'colors.' + mode + '.' + role))
    }
    const missing = warnings.find((item) => item.location === 'colors.dark' || item.location === 'colors.light')
    message.textContent = missing
      ? (own ? 'Relay’s' : 'The theme’s') + ' colors are still in use in ' + (colors.light ? 'dark' : 'light') + ' mode.'
      : ''
    undo.hidden = !previous
    reset.textContent = own ? 'Relay’s colors' : 'The theme’s colors'
    reset.disabled = !Object.keys(colors).length
    copyOptions.disabled = (own && reset.disabled) || fields.some(({ text }) => text.ariaInvalid === 'true')
  }

  function apply(next: Colors, replace = false) {
    colors = next
    save(colors, notice)
    show(replace)
    redraw()
  }

  function edit(role: Field, value: string) {
    const next = withColor(colors, mode, role, value)
    const checked = readTheme(theme.name, next)
    const { text, hint, reset, defaultLabel } = fields.find((item) => item.role === role)!
    if (!checked.ok) {
      text.ariaInvalid = 'true'
      reset.hidden = false
      defaultLabel.hidden = true
      hint.textContent = role === 'paper' ? 'Pick a solid background color.' : checked.diagnostics[0].repair
      copyOptions.disabled = true
      return
    }
    text.removeAttribute('aria-invalid')
    previous = undefined
    apply(next)
  }

  for (const button of [day, night]) {
    button.onclick = () => {
      if (button.value !== mode) changeMode()
    }
  }
  function chosen() {
    return {
      ...(theme.name !== 'switchboard' && { theme: theme.name }),
      ...(Object.keys(colors).length && { colors }),
    }
  }
  copyOptions.onclick = () =>
    copy(Object.entries(chosen()).map(([key, value]) => key + ': ' + JSON.stringify(value, null, 2)).join(',\n'))
  reset.onclick = () => {
    previous = colors
    apply({}, true)
    undo.focus()
  }
  undo.onclick = () => {
    if (!previous) return
    const restored = previous
    previous = undefined
    apply(restored, true)
    reset.focus()
  }
  panel.onkeydown = (event) => {
    if (previous && event.target === undo && (event.metaKey || event.ctrlKey) && event.key === 'z') {
      event.preventDefault()
      undo.click()
    }
  }
  show(true)
  return {
    /** The `theme` and `colors` to draw with. Each is left out while it's Relay's own. */
    get options() {
      return chosen()
    },
    setMode(next: Mode) {
      mode = next
      show(true)
    },
  }
}
