/** A disclosure tree with separate actions for opening a view and expanding its children. */
function button(label, action) {
  const button = document.createElement('button')
  button.textContent = label
  button.onclick = action
  return button
}

function tree(views, parent, choose) {
  const ul = document.createElement('ul')
  for (const view of views.values()) {
    if (view.path.split('.').slice(0, -1).join('.') !== parent) continue
    const li = document.createElement('li'),
      row = document.createElement('div')
    const children = tree(views, view.path, choose)
    if (children.childElementCount) {
      const toggle = button('−', () => {
        children.hidden = !children.hidden
        toggle.textContent = children.hidden ? '+' : '−'
        toggle.setAttribute('aria-expanded', String(!children.hidden))
      })
      toggle.className = 'disclosure'
      toggle.setAttribute('aria-label', 'Children of ' + view.title)
      toggle.setAttribute('aria-expanded', 'true')
      row.append(toggle)
    }
    const target = button(view.title, () => choose(view.path))
    target.dataset.go = view.path
    row.append(target)
    li.append(row, children)
    ul.append(li)
  }
  return ul
}

/** Wire the local tree, current location, return control and spoken location. */
export function navigation(scope, views, go, back) {
  const get = (id) => scope.getElementById(id)
  const toggle = get('explore'),
    outline = get('outline'),
    crumbs = get('crumbs')
  get('path').hidden = views.size < 2
  function expand(open) {
    outline.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  }
  toggle.onclick = () => {
    expand(outline.hidden)
    if (!outline.hidden) (outline.querySelector('[aria-current]') || outline.querySelector('[data-go]'))?.focus()
  }
  get('path').onkeydown = (e) => {
    if (e.key === 'Escape') {
      expand(false)
      toggle.focus()
    }
  }
  scope.addEventListener('focusin', (e) => {
    if (!get('path').contains(e.target)) expand(false)
  })
  scope.addEventListener('click', (e) => {
    if (!get('path').contains(e.target)) expand(false)
  })
  outline.replaceChildren(
    tree(views, '', (path) => {
      expand(false)
      go(path, 'outline')
    }),
  )
  const targets = [...outline.querySelectorAll('[data-go]')]
  get('back').onclick = back
  return (view, prior) => {
    expand(false)
    const parts = view.path.split('.')
    const branch = parts.map((_, i) => views.get(parts.slice(0, i + 1).join('.')))
    for (const target of targets) {
      if (target.dataset.go === view.path) target.setAttribute('aria-current', 'location')
      else target.removeAttribute('aria-current')
    }
    const active = targets.find((t) => t.dataset.go === view.path)
    for (
      let list = active?.closest('ul');
      list?.parentElement?.matches('li');
      list = list.parentElement.closest('ul')
    ) {
      const disclosure = list.parentElement.querySelector('.disclosure')
      if (list.hidden) disclosure.click()
    }
    get('back').hidden = !prior
    if (prior) get('back').setAttribute('aria-label', 'Back to ' + prior.title)
    crumbs.replaceChildren()
    for (const ancestor of branch.slice(0, -1)) {
      const separator = document.createElement('span')
      separator.className = 'separator'
      separator.textContent = '›'
      crumbs.append(
        button(ancestor.title, () => go(ancestor.path, 'ancestor')),
        separator,
      )
    }
    crumbs.append(view.title)
    const parent = branch
      .slice(0, -1)
      .map((v) => v.title)
      .join(' › ')
    crumbs.setAttribute('aria-label', view.title + (parent ? ' inside ' + parent : ''))
  }
}
