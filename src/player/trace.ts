/** Follows connections in the two published drawings of a still flowchart. */

type Hop = { part: Part; route: string; label?: string }
type Part = { id: string; name: string; from: Hop[]; to: Hop[]; members: Part[] }

function connections(map: HTMLElement) {
  const parts = new Map<string, Part>()
  const drawings = [...map.querySelectorAll('[data-layout]')]
  const names = map.querySelectorAll<SVGElement>('metadata[data-part]')
  for (const { dataset: { part, name } } of names) {
    if (!part || !name) continue
    const id = CSS.escape(part)
    if (drawings.every((svg) => svg.querySelector(`[data-node="${id}"],[data-group="${id}"]`)))
      parts.set(part, { id: part, name, from: [], to: [], members: [] })
  }
  for (const { dataset } of names) {
    const member = parts.get(dataset.part!)
    if (member) parts.get(dataset.in!)?.members.push(member)
  }
  for (const { dataset } of map.querySelectorAll<SVGGElement>('[data-layout=wide] [data-route]')) {
    const { route, label, both } = dataset
    const from = parts.get(dataset.from!), to = parts.get(dataset.to!)
    if (!route || !from || !to) continue
    from.to.push({ part: to, route, label })
    to.from.push({ part: from, route, label })
    if (both !== undefined && from !== to) {
      to.to.push({ part: from, route, label })
      from.from.push({ part: to, route, label })
    }
  }
  const linked = [...parts.values()].filter((part) => part.from.length || part.to.length)
  const nodes = linked.filter((part) => !part.members.length)
  const start = nodes.find((part) => !part.from.length) ?? nodes[0] ?? linked[0]
  return { parts, start }
}

function highlight(map: HTMLElement, selected?: Part, last?: string) {
  const hops = selected ? [...selected.from, ...selected.to] : []
  const routes = new Set(hops.map((hop) => hop.route))
  const lit = new Set(hops.map((hop) => hop.part))
  if (selected) lit.add(selected)
  for (const part of lit) for (const member of part.members) lit.add(member)
  const ids = new Set([...lit].map((part) => part.id))
  for (const item of map.querySelectorAll<SVGElement>('[data-node],[data-group]')) {
    const id = item.dataset.node ?? item.dataset.group!
    item.toggleAttribute('data-dim', !!selected && !ids.has(id))
    item.toggleAttribute('data-selected', id === selected?.id)
  }
  for (const item of map.querySelectorAll<SVGElement>('[data-route],[data-terminal],[data-route-label]')) {
    const id = item.dataset.route ?? item.dataset.terminal ?? item.dataset.routeLabel!
    item.toggleAttribute('data-dim', !!selected && !routes.has(id))
    item.toggleAttribute('data-last', id === last)
  }
}

/** The part's outline in the drawing this width shows. */
function outlineOf(map: HTMLElement, { id }: Part) {
  const name = CSS.escape(id)
  const outlines = map.querySelectorAll(`[data-node="${name}"] .face,[data-group="${name}"] :is(rect,path)`)
  return [...outlines].find((item) => item.getClientRects().length)
}

/** What scrolls the map up and down: the nearest scrolling box around it, or the page. */
function scrollerOf(map: HTMLElement) {
  for (let box = map.parentElement; box && box !== document.body; box = box.parentElement)
    if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY)) return box
}

/** Center within the map. Only a reader's move can also scroll what holds the map, to clear the panel. */
function center(map: HTMLElement, part: Part, panel?: HTMLElement) {
  const box = outlineOf(map, part)?.getBoundingClientRect()
  if (!box) return
  const bounds = map.getBoundingClientRect()
  // A host can zoom the map. Boxes are measured on screen, and the map scrolls in its own pixels.
  const zoom = bounds.width / map.offsetWidth
  const behavior = panel && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant'
  // Account for the map's own scroll before moving the page, even while it is still animating.
  const available = map.scrollHeight - map.clientHeight
  const middle = (box.top - bounds.top + box.height / 2) / zoom - map.clientHeight / 2
  const top = Math.max(0, Math.min(available, map.scrollTop + middle)) - map.scrollTop
  map.scrollBy({ left: (box.left - bounds.left + box.width / 2) / zoom - map.clientWidth / 2, top, behavior })
  if (!panel) return
  const scroller = scrollerOf(map)
  const frame = scroller?.getBoundingClientRect()
  const padding = parseFloat(getComputedStyle(scroller ?? document.documentElement).scrollPaddingTop) || 0
  const above = Math.max(0, frame?.top ?? 0) + padding
  const below = Math.min(innerHeight, frame?.bottom ?? innerHeight) - panel.getBoundingClientRect().height
  const start = box.top - top * zoom
  if (start < above || start + box.height > below)
    (scroller ?? window).scrollBy({ top: start + (box.height - above - below) / 2, behavior })
}

function button(text: string, click: () => void) {
  const control = document.createElement('button')
  control.type = 'button'
  control.textContent = text
  control.onclick = click
  return control
}

type Walk = (part: Part, route?: string) => void

function list(side: string, hops: Hop[], walk: Walk, last?: string) {
  const row = document.createElement('div')
  const title = document.createElement('span')
  title.textContent = side
  const links = document.createElement('ul')
  links.setAttribute('aria-label', side)
  for (const { part, route, label } of hops) {
    const item = document.createElement('li')
    const control = button(part.name + (label ? ' · ' + label : ''), () => walk(part, route))
    if (route === last) control.setAttribute('aria-current', 'step')
    item.append(control)
    links.append(item)
  }
  row.append(title, links)
  return row
}

function choices(selected: Part, walk: Walk, clear: () => void, last?: string) {
  const group = document.createElement('div')
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', selected.name)
  const title = document.createElement('strong')
  title.tabIndex = -1
  title.textContent = selected.name
  const heading = document.createElement('header')
  heading.append(title, button('Clear', clear))
  group.append(heading)
  if (selected.from.length) group.append(list('From', selected.from, walk, last))
  // A two-way link appears in both lists. Mark just one way back.
  const marked = selected.from.some((hop) => hop.route === last)
  if (selected.to.length) group.append(list('To', selected.to, walk, marked ? undefined : last))
  return group
}

/** Tells a page around the figure which part is selected, or that none is. */
const announce = (map: HTMLElement, id?: string) =>
  map.dispatchEvent(new CustomEvent('relay-trace', { bubbles: true, detail: id }))

function controls(map: HTMLElement, start: Part) {
  const prompt = map.dataset.follow !== undefined
  const panel = document.createElement('div')
  panel.className = 'relay-trace'
  const status = document.createElement('span')
  status.className = 'relay-hidden'
  status.setAttribute('role', 'status')
  const entry = button('Follow a connection', () => walk(start))
  map.after(panel, status)
  if (prompt) panel.append(entry)

  function walk(part: Part, route?: string, restore = false) {
    const fromPanel = panel.contains(document.activeElement)
    map.dataset.trace = part.id
    if (route) map.dataset.hop = route
    else delete map.dataset.hop
    highlight(map, part, route)
    panel.replaceChildren(choices(part, walk, () => clear(), route))
    // A list in a short pane would leave no drawing above it.
    const pane = scrollerOf(map)
    panel.style.maxHeight = pane ? Math.max(120, pane.clientHeight * 0.4) + 'px' : ''
    panel.scrollTop = 0
    if (fromPanel) panel.querySelector('strong')!.focus({ preventScroll: true })
    status.textContent = fromPanel || restore ? '' : part.name
    center(map, part, restore ? undefined : panel)
    if (!restore) announce(map, part.id)
  }

  function clear(destroy = false) {
    delete map.dataset.trace
    delete map.dataset.hop
    highlight(map)
    const focused = panel.contains(document.activeElement)
    panel.replaceChildren()
    if (destroy) return
    if (prompt) panel.append(entry)
    if (focused) (prompt ? entry : map).focus({ preventScroll: true })
    status.textContent = ''
    announce(map)
  }
  return { panel, status, walk, clear }
}

function listen(
  figure: HTMLElement, map: HTMLElement, parts: Map<string, Part>, start: Part,
  { panel, walk, clear }: ReturnType<typeof controls>, signal: AbortSignal,
) {
  map.addEventListener('click', (event) => {
    const target = event.target
    if (!(target instanceof Element) || target.closest('button,a')) return
    const id = target.closest<SVGElement>('[data-node]')?.dataset.node
    const part = id && parts.get(id)
    map.focus({ preventScroll: true })
    if (part) walk(part)
    else clear()
  }, { signal })
  // A page can select a part too, as Playground does from its list.
  map.addEventListener('relay-select', (event) => {
    const part = parts.get((event as CustomEvent<string>).detail)
    if (part) walk(part)
    else clear()
  }, { signal })
  figure.addEventListener('keydown', (event) => {
    const part = parts.get(map.dataset.trace!)
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (event.key === 'Escape' && part) clear()
    else if (event.target !== map && !panel.contains(event.target as Node)) return
    else if (event.key === 'Enter' && event.target === map) {
      if (!part) walk(start)
      else center(map, part, panel)
    } else if (part && ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) {
      const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
      const next = back ? part.from[0] : part.to[0]
      if (!next) return
      walk(next.part, next.route)
    } else return
    event.preventDefault()
  }, { signal })
}

/** Lets a reader select a part and walk along its links. */
export function trace(figure: HTMLElement, map: HTMLElement): { destroy(): void } {
  const { parts, start } = connections(map)
  if (!start) return { destroy() {} }
  const events = new AbortController()
  const selected = () => parts.get(map.dataset.trace!)
  const ui = controls(map, start)
  listen(figure, map, parts, start, ui, events.signal)
  map.dataset.tracing = ''
  map.setAttribute('aria-keyshortcuts', 'Enter ArrowLeft ArrowUp ArrowRight ArrowDown Escape')
  const saved = selected()
  if (saved) ui.walk(saved, map.dataset.hop, true)
  if (map.dataset.traceFocus && document.activeElement === map) {
    const targets = ui.panel.querySelectorAll<HTMLElement>('strong,button')
    targets[Number(map.dataset.traceFocus)]?.focus({ preventScroll: true })
  }
  delete map.dataset.traceFocus
  const resize = new ResizeObserver(() => {
    const part = selected()
    if (part) center(map, part)
  })
  resize.observe(map)
  return {
    destroy() {
      events.abort()
      resize.disconnect()
      delete map.dataset.tracing
      map.removeAttribute('aria-keyshortcuts')
      ui.clear(true)
      ui.panel.remove()
      ui.status.remove()
    },
  }
}
