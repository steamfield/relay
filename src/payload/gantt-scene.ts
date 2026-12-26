/** Checks the tasks, dependencies and calendar of a plan before either drawing reaches the renderer. */
import type { Changes, Diagram, Plan } from '../contract.js'
import { readDay } from '../plan-dates.js'
import { idsIn } from '../paths.js'
import { check, id, lines, list, oneOf, optional, path, record, text, unique } from './check.js'
import { checkDrawings, ganttGeometry, mostMarkers, mostIntervals } from './gantt-geometry.js'
import { ganttLimits, longLabel } from '../limits.js'
import { accessible, nodeFields, sceneFields, type SceneType } from './scene.js'
import { mark } from './views.js'

const node = record({
  ...nodeFields,
  shape: oneOf('square'),
  kind: oneOf('service'),
  status: oneOf(false),
  outside: oneOf(false),
  rows: list(id, 0),
  owners: list(id, 0),
  details: list(id, 0),
})
const name = lines(longLabel)
const changes = record({
  view: path,
  parts: list(record({ id, name }), 6),
  place: optional(name),
  paths: list(record({ path, name }), 6, 1),
})
const day = text(23)
const task = record({
  id,
  from: day,
  to: day,
  status: optional(oneOf('done', 'active')),
  critical: mark,
  milestone: mark,
  changes: optional(changes),
})
const plan = record({
  times: mark,
  without: optional(oneOf('year', 'date')),
  tasks: list(task, ganttLimits.parts, 1),
  markers: optional(list(record({ label: text(80), at: day }), mostMarkers, 1)),
  off: optional(list(record({ from: day, to: day }), mostIntervals, 1)),
  today: optional(oneOf(false)),
  week: optional(oneOf(0, 2, 3, 4, 5, 6)),
})

function checkChanges({ parts, paths, place, view }: Changes, at: string) {
  unique(parts.map((part) => part.id), at + '.parts')
  unique(paths.map((part) => part.path), at + '.paths')
  check(parts.length || place, at + '.place')
  for (const target of paths)
    check(target.path === view || target.path.startsWith(view + '.'), at + '.paths')
  const below = paths.filter(({ path }) => path !== view).map(({ path }) => idsIn(path.slice(view.length + 1))[0])
  check([...new Set(below)].join('\n') === parts.map((part) => part.id).join('\n'), at + '.parts')
}

function checkCalendar({ times, tasks, off = [], markers = [] }: Plan) {
  const valid = (date: string) => date.length === (times ? 23 : 10) && readDay(date) !== undefined
  for (const [i, { from, to, milestone }] of tasks.entries()) {
    const at = '$.plan.tasks[' + i + ']'
    check(valid(from), at + '.from')
    check(valid(to) && (milestone ? from === to : from < to || (times && from === to)), at + '.to')
  }
  const first = new Date(Math.min(...tasks.map(({ from }) => readDay(from)!)))
  const limit = first.setUTCFullYear(first.getUTCFullYear() + 100)
  check(tasks.every(({ to }) => readDay(to)! <= limit), '$.plan.tasks')
  for (const [i, { from, to }] of off.entries()) {
    const at = '$.plan.off[' + i + ']'
    check(valid(from) && (!i || from > off[i - 1].to), at + '.from')
    check(valid(to) && from < to, at + '.to')
  }
  for (const [i, marker] of markers.entries()) check(valid(marker.at), '$.plan.markers[' + i + '].at')
}

function checkTasks(view: Diagram) {
  const { tasks } = view.plan!
  check(tasks.length === view.nodes.length, '$.plan.tasks')
  for (const [i, { id, changes }] of tasks.entries()) {
    const node = view.nodes[i]
    const at = '$.plan.tasks[' + i + ']'
    check(id === node.id, at + '.id')
    if (changes) {
      check(!node.href && !node.inside, at + '.changes')
      checkChanges(changes, at + '.changes')
    }
  }
  const ids = new Set(tasks.map(({ id }) => id))
  for (const [i, { from, to }] of view.edges.entries())
    check(from !== to && ids.has(from) && ids.has(to), '$.edges[' + i + ']')
  for (const [i, group] of view.groups.entries()) check(!group.inside, '$.groups[' + i + '].inside')
}

/**
 * Checks a Gantt chart and both drawings of its calendar.
 *
 * @throws Invalid if a task is malformed or a drawing disagrees with the plan.
 */
export const ganttScene: SceneType = {
  rule: record({
    ...sceneFields(ganttLimits, ganttGeometry, 'gantt', node),
    type: oneOf('gantt'),
    plan,
    accessible,
  }),
  check(view) {
    checkTasks(view)
    checkCalendar(view.plan!)
    checkDrawings(view)
  },
}
