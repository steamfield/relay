/** Builds the outline, breadcrumbs and back button for a connected run of views. */
import { parentOf } from '../paths.js'
import type { Views, View } from './targets.js'

function button(label: string, action: () => void) {
  const el = document.createElement('button')
  el.type = 'button'
  el.textContent = label
  el.onclick = action
  return el
}

/** An outline with separate destinations and disclosure actions. */
export function navigation(root: HTMLElement, views: Views, go: (path: string) => void, back: () => void) {
  const bar = document.createElement('nav')
  bar.className = 'relay-path'
  bar.setAttribute('aria-label', 'Diagram views')
  const previous = button('← Back', back)
  const crumbs = document.createElement('div')
  crumbs.className = 'relay-crumbs'
  const heading = document.createElement('strong')
  heading.tabIndex = -1
  heading.setAttribute('role', 'heading')
  heading.setAttribute('aria-level', '3')
  const outline = document.createElement('div')
  outline.className = 'relay-outline'
  const toggle = button('Views', () => {
    show(outline.hidden)
    if (!outline.hidden)
      outline.querySelector<HTMLButtonElement>('[aria-current]')?.focus({ preventScroll: true })
  })
  toggle.className = 'relay-views'
  toggle.setAttribute('aria-label', 'Views')
  const choices = new Map<string, HTMLButtonElement>()
  const branches = new Map<string, (open: boolean) => void>()
  const announce = document.createElement('span')
  announce.className = 'relay-location'
  announce.setAttribute('role', 'status')

  function tree(path: string) {
    const list = document.createElement('ul')
    for (const child of views.values()) {
      if (parentOf(child.path) !== path) continue
      const row = document.createElement('li')
      const nested = tree(child.path)
      if (nested.childElementCount) {
        const expand = button('−', () => disclose(nested.hidden))
        function disclose(open: boolean) {
          nested.hidden = !open
          expand.textContent = open ? '−' : '+'
          expand.setAttribute('aria-expanded', String(open))
        }
        expand.setAttribute('aria-label', 'Children of ' + child.title)
        disclose(true)
        branches.set(child.path, disclose)
        row.append(expand)
      }
      const target = button(child.title, () => go(child.path))
      choices.set(child.path, target)
      row.append(target)
      if (nested.childElementCount) row.append(nested)
      list.append(row)
    }
    return list
  }
  function show(open: boolean) {
    outline.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  }
  function dismiss(e: Event) {
    if (!e.composedPath().includes(bar)) show(false)
  }
  bar.onkeydown = (e) => {
    if (e.key === 'Escape' && !outline.hidden) {
      show(false)
      toggle.focus({ preventScroll: true })
    }
  }
  show(false)
  outline.append(tree(''))
  bar.append(previous, crumbs, toggle, outline, announce)
  if (views.size > 1) root.prepend(bar)
  const host = root.ownerDocument
  host.addEventListener('focusin', dismiss)
  host.addEventListener('click', dismiss)
  return {
    heading,
    toggle,
    update(view: View, prior?: View) {
      show(false)
      previous.hidden = !prior
      if (prior) previous.setAttribute('aria-label', 'Back to ' + prior.title)
      for (const [path, choice] of choices) {
        if (path === view.path) choice.setAttribute('aria-current', 'location')
        else choice.removeAttribute('aria-current')
      }
      crumbs.replaceChildren()
      const ancestors: View[] = []
      for (let path = parentOf(view.path); path; path = parentOf(path)) ancestors.unshift(views.get(path)!)
      for (const ancestor of ancestors) {
        branches.get(ancestor.path)?.(true)
        const separator = document.createElement('span')
        separator.textContent = '›'
        separator.setAttribute('aria-hidden', 'true')
        crumbs.append(
          button(ancestor.title, () => go(ancestor.path)),
          separator,
        )
      }
      branches.get(view.path)?.(true)
      heading.textContent = view.title
      crumbs.append(heading)
      return [view.title, ...ancestors.map((a) => a.title)].join(' inside ')
    },
    announce(location: string) {
      if (announce.textContent !== location) announce.textContent = location
    },
    destroy() {
      host.removeEventListener('focusin', dismiss)
      host.removeEventListener('click', dismiss)
      bar.remove()
    },
  }
}
