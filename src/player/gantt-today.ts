/** Today's line in a plan, on the day the reader's own calendar shows. */
import type { PlanData } from '../contract.js'
import { readDay } from '../plan-dates.js'

/** Room for half the word Today at the edge of a drawing. */
const halfName = 24

function draw(group: SVGGElement, x: number) {
  const { today, y, top, bottom } = group.dataset
  const name = today === 'name'
  const mark = document.createElementNS(group.namespaceURI, name ? 'text' : 'path')
  if (name) {
    const width = group.ownerSVGElement!.viewBox.baseVal.width
    mark.setAttribute('text-anchor', x < halfName ? 'start' : x > width - halfName ? 'end' : 'middle')
    mark.setAttribute('x', String(x))
    mark.setAttribute('y', y!)
    mark.textContent = 'Today'
  } else mark.setAttribute('d', `M${x} ${top}V${bottom}`)
  group.append(mark)
}

/** Draws today's line and its name into both drawings, and returns what takes them out. */
export function today(figure: HTMLElement, { today }: PlanData): () => void {
  if (!today) return () => {}
  const { wide, compact } = today
  const first = readDay(today.first)!
  const last = readDay(today.last)!
  const timed = today.first.includes('T')
  const groups = figure.querySelectorAll<SVGGElement>('[data-today]')
  let drawn: number | undefined

  function clear() {
    for (const group of groups) group.replaceChildren()
  }
  function update() {
    const now = new Date()
    // Put local calendar fields on the plan's uniform scale, even on a day the clocks change.
    const time = Date.UTC(
      now.getFullYear(), now.getMonth(), now.getDate(),
      timed ? now.getHours() : 12, timed ? now.getMinutes() : 0,
    )
    if (time === drawn) return
    drawn = time
    clear()
    if (time < first || time >= last) return
    const fraction = (time - first) / (last - first)
    for (const group of groups) {
      const [left, right] = group.closest('[data-layout="wide"]') ? wide : compact
      draw(group, left + (right - left) * fraction)
    }
  }
  update()
  document.addEventListener('visibilitychange', update)
  return () => {
    document.removeEventListener('visibilitychange', update)
    clear()
  }
}
