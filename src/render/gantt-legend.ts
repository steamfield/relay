/** The legend of a Gantt chart: only the marks that are in the drawing. */
import type { Diagram } from '../contract.js'
import { markWords } from '../plan-words.js'
import { isStacked, taskMark } from './gantt-bars.js'
import { text } from './text.js'
import type { legend } from './legend.js'
import { fill, stroke, type Plates } from './plates.js'

type Name = keyof typeof markWords

/** The order of the entries, each with room for its words at 13 px. */
const wordRoom: [Name, number][] = [
  ['done', 34], ['active', 64], ['later', 72], ['critical', 48], ['milestone', 54], ['off', 52],
]
const wordsAt = 40
const between = 20
const firstRow = 14
const rowHeight = 30
const lastRow = 34

function usedIn({ plan }: Diagram, hasDaysOff: boolean): Record<Name, boolean> {
  const { tasks } = plan!
  // A diamond looks the same whatever its state, apart from the check.
  const bars = tasks.filter(({ milestone }) => !milestone)
  return {
    done: tasks.some(({ status }) => status === 'done'),
    active: bars.some(({ status }) => status === 'active'),
    later: bars.some(({ status }) => !status),
    critical: bars.some(({ critical }) => critical),
    milestone: tasks.some(({ milestone }) => milestone),
    off: hasDaysOff,
  }
}

function sample(name: Name, plates: Plates) {
  const p = plates.ordinary
  if (name === 'milestone') return taskMark({ milestone: true }, { bar: { x: 6, y: 1, w: 18, h: 18 } }, plates)
  if (name === 'off') return (
    `<rect width="30" height="20" ${fill(p.paper)} ${stroke(p.border)}/>` +
    `<rect x="10" width="10" height="20" ${fill(p.tint)}/>`
  )
  const bar = { x: 0, y: 1, w: 30, h: 18 }
  if (name === 'done') return taskMark({ status: 'done' }, { bar, check: { x: 9, y: 4 } }, plates)
  if (name === 'active') return taskMark({ status: 'active' }, { bar }, plates)
  return taskMark(name === 'critical' ? { critical: true } : {}, { bar }, plates)
}

/** @param width - What the page shows. Entries wrap to it. */
export function planLegend(
  view: Diagram,
  layout: 'wide' | 'compact',
  plates: Plates,
  left: number,
  top: number,
  width: number,
): ReturnType<typeof legend> {
  const plan = view.layouts[layout].plan!
  const used = usedIn(view, plan.off.length > 0)
  const margin = isStacked(plan) ? 2 : 14
  let x = margin, y = firstRow, markup = ''
  for (const [name, room] of wordRoom) {
    if (!used[name]) continue
    if (x > margin && x + wordsAt + room > width - 2) {
      x = margin
      y += rowHeight
    }
    const words = text(markWords[name], wordsAt, 15, plates.ordinary.heading)
    markup += `<g transform="translate(${left + x} ${top + y})">${sample(name, plates)}${words}</g>`
    x += wordsAt + room + between
  }
  return { markup: `<g data-legend="">${markup}</g>`, height: y + lastRow }
}
