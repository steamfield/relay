/** Matches published views to their figures and positions buttons over the parts that open. */
import { join, spelledPath } from '../paths.js'
import { failure, insideText, sameInside, success, type Story, type Result } from '../contract.js'
import { drawsAll } from '../player/index.js'
import { canPlay, decodeScene } from '../player/playable.js'
import { decodeIndex, type ViewIndex } from '../payload/playing.js'

type Entry = ViewIndex['views'][number]
export type View = Entry & { figure: HTMLElement; story: Story | null }
export type Views = Map<string, View>
/** All the destinations in a section and the palette they share. */
export type Section = Pick<ViewIndex, 'palette'> & { views: Views }

/** Finds a part or a group in one of the two drawings. The legend of a wide sequence is a drawing beside it. */
function drawnAs(map: HTMLElement, layout: string, id: string) {
  const name = CSS.escape(id)
  return map.querySelector(
    `:scope > [data-layout="${layout}"] :is([data-node="${name}"], [data-group="${name}"])`,
  )
}

/** Whether a target shows these words. The legend can break them over several lines, which leaves out a space. */
function says(drawn: Element, words: string) {
  const bare = (text: string) => text.replace(/\s/g, '')
  const shown = Array.from(drawn.querySelectorAll('text'), (line) => line.textContent).join('')
  return bare(shown).includes(bare(words))
}

/** Validate the complete static run before hiding even one figure. */
export function resolve(root: HTMLElement): Result<Section> {
  const bad = (reason: string) =>
    failure('E_PAYLOAD', reason, 'Rebuild the connected figures and their index together.')
  const scripts = root.querySelectorAll('[data-relay-index]')
  if (
    scripts.length !== 1 ||
    !scripts[0].matches('script[type="application/json"]') ||
    scripts[0].parentElement !== root ||
    root.querySelector('[data-relay-root]')
  )
    return bad('The diagram needs one local view index.')
  const decoded = decodeIndex(scripts[0].textContent)
  if (!decoded.ok) return decoded
  const { scope, views, palette } = decoded.value
  const figures = root.querySelectorAll<HTMLElement>('.relay-figure')
  if (scope !== root.dataset.relayRoot || figures.length !== views.length)
    return bad('The figure set differs from the view index.')
  const result: Views = new Map()
  for (const [i, entry] of views.entries()) {
    const figure = figures[i]
    const map = figure.querySelector<HTMLElement>(':scope > .relay-map')
    const missing = () => bad('Missing, duplicate or foreign targets in ' + spelledPath(entry.path) + '.')
    if (
      figure.dataset.metrics !== 'system-1' ||
      !['auto', 'dark', 'light'].includes(figure.dataset.theme ?? '') ||
      !figure.querySelector(':scope > figcaption') ||
      !map ||
      figure.id !== entry.figureId ||
      figure.parentElement !== root ||
      !figure.matches('figure') ||
      root.querySelectorAll('[id="' + entry.figureId + '"]').length !== 1 ||
      figure.querySelectorAll('.relay-map').length !== 1
    )
      return missing()
    if (!drawsAll(figure, map, entry)) return missing()
    for (const layout of ['wide', 'compact']) {
      for (const { id, inside } of [...entry.nodes, ...entry.groups]) {
        const drawn = drawnAs(map, layout, id)!
        const faces = drawn.querySelectorAll('.face').length
        if ((drawn.matches('[data-node]') && faces !== 1) || (inside && !says(drawn, insideText(inside))))
          return missing()
      }
    }
    const data = figure.querySelectorAll('[data-relay-scene]')
    let story: Story | null = null
    const preview = figure.querySelector(':scope > .relay-preview')
    const transcript = figure.querySelector('figcaption .relay-transcript')
    if (data.length || transcript || preview) {
      if (
        !transcript ||
        data.length !== 1 ||
        data[0].parentElement !== figure ||
        !data[0].matches('script[type="application/json"]')
      )
        return missing()
    }
    // A view whose type isn't loaded opens as a still.
    if (data.length && canPlay(figure)) {
      const decodedScene = decodeScene(data[0].textContent, figure.dataset.metrics)
      if (!decodedScene.ok) return decodedScene
      const scene = decodedScene.value
      if (palette && scene.palette) return bad('The section and a figure both set a palette.')
      if (
        !scene.story ||
        !preview !== !!scene.story.whole ||
        figure.dataset.type !== scene.type ||
        scene.type !== entry.type ||
        scene.path !== entry.path ||
        ![...entry.nodes, ...entry.groups].every(({ id, inside }) =>
          [...scene.nodes, ...scene.groups].some((part) => part.id === id && sameInside(part.inside, inside)),
        )
      )
        return missing()
      story = scene.story
    }
    result.set(entry.path, { ...entry, figure, story })
  }
  return success({ views: result, palette })
}

/** The drawing in sight for this width. A long plan on a phone is an element that holds several. */
export function visibleSvg(map: HTMLElement) {
  return Array.from(map.querySelectorAll<SVGSVGElement>(':scope > [id]')).find(
    (el) => el.getClientRects().length,
  )
}

/** Keep the same native button through player draws, theme switches and container changes. */
export function targets(map: HTMLElement, view: View, views: Views, open: (id: string) => void) {
  const buttons = new Map<string, HTMLButtonElement>()
  for (const { id, inside } of [...view.nodes, ...view.groups]) {
    if (!inside) continue
    const destination = views.get(join(view.path, id))!
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'relay-enter'
    button.value = id
    button.setAttribute('aria-label', 'Explore ' + destination.title)
    button.title = destination.title + ' · ' + insideText(inside)
    button.onclick = () => open(id)
    buttons.set(id, button)
    map.append(button)
  }
  let wasOverflowing = false
  function position() {
    const svg = visibleSvg(map)
    const overflow = !view.story && !!svg && svg.getBoundingClientRect().width > map.clientWidth
    map.classList.toggle('relay-overflow', overflow)
    // A plan reads from its left edge.
    if (overflow && !wasOverflowing && view.type !== 'gantt') {
      // Keep the entry points in sight on an asymmetric map at phone width.
      const incoming = new Set(view.edges.map((edge) => edge.to))
      const starts = Array.from(svg.querySelectorAll<SVGGElement>('[data-node]'))
        .filter((el) => !incoming.has(el.dataset.node!))
        .map((el) => el.getBoundingClientRect())
      const top = Math.min(...starts.map((b) => b.y))
      const first = starts.filter((b) => b.y < top + 150)
      if (first.length)
        map.scrollLeft =
          (Math.min(...first.map((b) => b.left)) + Math.max(...first.map((b) => b.right))) / 2 -
          map.getBoundingClientRect().left -
          map.clientWidth / 2
    }
    wasOverflowing = overflow
    const origin = map.getBoundingClientRect()
    for (const [id, button] of buttons) {
      const drawn = svg && drawnAs(map, svg.dataset.layout!, id)
      const face = drawn?.querySelector<SVGGraphicsElement>(drawn.matches('[data-node]') ? '.face' : 'text')
      const pin = map.querySelector(`[data-pin="${CSS.escape(id)}"]`)
      const box = (pin ?? face)?.getBoundingClientRect()
      const bounds = pin ? box : face?.ownerSVGElement!.getBoundingClientRect()
      button.hidden =
        // A browser can keep the old size of what a closed section hides.
        !!drawn?.matches('details:not([open]) > :not(summary) *') ||
        !box?.width ||
        !box.height ||
        !bounds ||
        box.top < bounds.top - 1 ||
        box.bottom > bounds.bottom + 1 ||
        box.left < bounds.left - 1 ||
        box.right > bounds.right + 1
      if (!box || button.hidden) continue
      const height = Math.max(box.height, 30)
      Object.assign(button.style, {
        left: box.left - origin.left - map.clientLeft + map.scrollLeft + 'px',
        top: box.top - origin.top - map.clientTop + map.scrollTop + (box.height - height) / 2 + 'px',
        width: box.width + 'px',
        height: height + 'px',
      })
    }
  }
  // A map at its greatest height keeps it when a section opens, but what is inside it doesn't.
  const resize = new ResizeObserver(position)
  for (const el of [map, ...map.querySelectorAll('.relay-sections')]) resize.observe(el)
  // A pinned legend stays put while the map scrolls under it.
  map.addEventListener('scroll', position)
  view.figure.addEventListener('relay-draw', position)
  position()
  return {
    buttons,
    destroy() {
      resize.disconnect()
      map.removeEventListener('scroll', position)
      map.classList.remove('relay-overflow')
      view.figure.removeEventListener('relay-draw', position)
      for (const button of buttons.values()) {
        button.onclick = null
        button.remove()
      }
    },
  }
}
