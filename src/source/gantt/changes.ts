/** Reads the paths a task changes and suggests a declaration when the task has no ID. */
import { oneLine } from '../../contract.js'
import type { argumentsFor } from '../arguments.mjs'
import type { GanttGraph } from '../mermaid/gantt.js'
import type { GanttModel } from '../mermaid/parse.js'
import type { Requested } from '../parse.js'
import { fail } from '../syntax.mjs'
import type { DateFormat } from './date-format.js'
import type { Places, Times } from './schedule.js'

const mostParts = 6
const reserved = new Set(['done', 'active', 'crit', 'milestone', 'vert', 'after', 'until'])

function unusedId(name: string, taken: Set<string>) {
  const word = name.split(/\s/, 1)[0].toLowerCase().replace(/(?![_-])\p{P}/gu, '')
  if (/^\w[\w-]*$/.test(word) && !reserved.has(word) && !taken.has(word)) return word
  let number = 1
  while (taken.has('task' + number)) number++
  return 'task' + number
}

/**
 * Inserts an ID before the first field of a task without one, and keeps the author's spelling of the rest.
 * @returns The line, and the chart with that line in it. Nothing when no such task has this name.
 */
export function taskLine(
  name: string, graph: GanttGraph, { tasks, source }: GanttModel, places: Places, dates: Times[], format: DateFormat,
) {
  const node = graph.nodes.find((part) => !part.declared && oneLine(part.label) === name)
  if (!node) return
  const index = tasks.findIndex((task) => task.id === node.id)
  const task = tasks[index]
  const written = new Set(tasks.filter((item) => item.fields.length === 3).map((item) => item.id))
  const id = unusedId(name, written)
  const at = places.field(index, task.start === undefined ? 'end' : 'start').start
  let insert = id + ', '
  if (task.start === undefined) {
    const previous = tasks[index - 1].id
    const start = written.has(previous) ? 'after ' + previous : format.write(dates[index - 1].next)
    insert += start + ', '
  }
  const line = source.slice(task.range.start, at) + insert + source.slice(at, task.range.end).trimEnd()
  return { line, chart: source.slice(0, task.range.start) + line + source.slice(task.range.end) }
}

/**
 * Read a task and its distinct paths without looking outside the chart.
 * @throws A positioned diagnostic for an invalid command or task reference.
 */
export function readChanges({ action, syntax, ref, names, token }: ReturnType<typeof argumentsFor>): Requested {
  const { args, range } = action
  if (args.length < 2) syntax('Name at least one part after the task.')
  const task = { id: ref(0, true), range: token(0) }
  if (args.length > mostParts + 1)
    fail('E_LIMIT', token(mostParts + 1), 'A task can change up to six parts.', 'Name the group around them.')
  const seen = new Set<string>()
  const paths = []
  for (let i = 1; i < args.length; i++) {
    const segments = names(i)
    if (seen.has(args[i])) fail('E_CONFLICT', token(i), 'This is already in the list.', 'Remove it.')
    seen.add(args[i])
    paths.push({ segments, range: token(i) })
  }
  return { task, paths, range }
}
