/** Reads tasks, sections, markers and what waits for what from a Mermaid Gantt chart. */
import { oneLine, type Plan, type Span } from '../../contract.js'
import { linkId } from '../../links.js'
import { ganttLimits } from '../../payload/limits.js'
import { dayLength, startOfMonth, startOfWeek, writeDay } from '../../plan-dates.js'
import { taskLine } from '../gantt/changes.js'
import { dateFormat, type DateFormat } from '../gantt/date-format.js'
import { daysOff } from '../gantt/days-off.js'
import { unknownTask } from '../gantt/problems.js'
import { schedule, type Places, type Times } from '../gantt/schedule.js'
import { inOrder } from '../notices.js'
import { fail } from '../syntax.mjs'
import { addAccessible } from './accessible.js'
import { address, ignore, ignoredWarnings, placesOf, type Ignored } from './clicks.js'
import type { Graph } from './flowchart.js'
import { parseGantt, type GanttModel, type GanttTree, type Locate, type Range } from './parse.js'
import { readPreamble } from './preamble.js'
import { checkCount, mention, readText, references, taskPlaces, trimmed } from './reading.js'
import { noStyles } from './styles.js'

/** A Gantt chart before Relay commands. Tasks are nodes, sections groups, and each `after` a link. */
export interface GanttGraph extends Graph {
  type: 'gantt'
  plan: Plan
  /** How to give the task with this name an ID, when it has none. */
  idRepair(name: string): string | undefined
}

type Task = GanttModel['tasks'][number]
const marker = (task: Task) => task.tags.includes('vert')
const named = (task: Task) => task.fields.length === 3
const markerLimit = 8
const formatLimit = 100
const weekdays = 'sunday monday tuesday wednesday thursday friday saturday'.split(' ')
const sectionId = (index: number) => 'section ' + (index + 1)

/** Reads a name, which can't be only a line break. */
function readName(text: string, at: Range, locate: Locate, what: string) {
  const name = readText(text, at, locate)
  if (!name.text.trim()) fail('E_SYNTAX', name.range, 'This ' + what + ' has no name.', 'Give it one.')
  return name
}

/** Reserve written IDs first so a later declaration can never displace a generated task. */
function prepareTasks({ model, locate }: GanttTree, places: Places) {
  const written = new Map<string, Span>()
  let markers = 0
  let count = 0
  for (const [index, task] of model.tasks.entries()) {
    const name = locate(trimmed(model.source, task.range.start, task.dataRange.start))
    if (marker(task)) checkCount(++markers, markerLimit, 'markers', name)
    else checkCount(++count, ganttLimits.parts, 'tasks', name)
    if (!named(task)) continue
    const { id } = task
    const range = places.id(index)
    if (/&#?\w+;/.test(id))
      fail('E_UNSUPPORTED', range, 'A task’s ID can’t have a code for a character.', 'Use letters and digits.')
    if (written.has(id))
      fail('E_CONFLICT', range, 'Two tasks have the ID ' + id + '.',
        'Give one of them another ID.', written.get(id))
    written.set(id, range)
  }
  let number = 0
  let previous: string | undefined
  const tasks = model.tasks.map((task) => {
    let { id } = task
    if (!named(task)) {
      do id = 'task' + ++number
      while (written.has(id))
    }
    const prevId = previous
    previous = id
    return { ...task, id, prevId }
  })
  return { ...model, tasks, dateFormat: model.dateFormat.trim() || 'YYYY-MM-DD' }
}

function readSections(graph: GanttGraph, { model, document, locate }: GanttTree) {
  const sections = document.children.filter((node) => node.type === 'Section')
  for (const [index, { text, range }] of sections.entries()) {
    const id = sectionId(index)
    const nodes = graph.nodes.filter((node) => node.group === id).map((node) => node.id)
    if (!nodes.length) continue
    const at = trimmed(model.source, range.start + 'section'.length, range.end)
    const labelRange = locate(at)
    checkCount(graph.groups.length + 1, ganttLimits.groups, 'sections', labelRange)
    const label = oneLine(readName(text, at, locate, 'section').text)
    graph.groups.push({ id, label, nodes, generated: true, idRange: labelRange, labelRange, range: locate(range) })
  }
}

function readTasks(graph: GanttGraph, { model, locate }: GanttTree, places: Places, dates: Times[]) {
  const { nodes, plan } = graph
  for (const [index, task] of model.tasks.entries()) {
    const { id, text, tags, section, range, dataRange } = task
    const at = trimmed(model.source, range.start, dataRange.start)
    const { text: label, range: labelRange } = readName(text, at, locate, marker(task) ? 'marker' : 'task')
    const from = writeDay(dates[index].from, plan.times)
    const idRange = named(task) ? places.id(index) : labelRange
    if (named(task)) mention(graph, id, idRange)
    if (marker(task)) {
      const markers = plan.markers ??= []
      markers.push({ label: oneLine(label), at: from })
      continue
    }
    nodes.push({
      id, label, labelRange, idRange, range: locate(range), shape: 'square', declared: named(task),
      group: section === undefined ? null : sectionId(section),
    })
    const status = tags.includes('active') ? 'active' : tags.includes('done') ? 'done' : undefined
    plan.tasks.push({
      id, from, to: writeDay(dates[index].to, plan.times),
      ...(status && { status }),
      ...(tags.includes('milestone') && { milestone: true }),
      ...(tags.includes('crit') && { critical: true }),
    })
  }
}

function dependencies(graph: Graph, { model, locate }: GanttTree, places: Places) {
  const written = new Set(model.tasks.filter(named).map((task) => task.id))
  const nodes = new Set(graph.nodes.map((node) => node.id))
  for (const [index, task] of model.tasks.entries()) {
    for (const field of ['start', 'end'] as const) {
      const start = field === 'start'
      if (!(start ? /^after\s/.test(task.start ?? '') : /^until\s/.test(task.end))) continue
      const at = places.field(index, field)
      for (const { id: from, range } of references(model.source, at, locate)) {
        if (written.has(from)) mention(graph, from, range)
        if (!start || marker(task) || !nodes.has(from)) continue
        const id = linkId(from, task.id)
        if (graph.edges.some((edge) => edge.id === id)) continue
        checkCount(graph.edges.length + 1, ganttLimits.links, 'links', range)
        graph.edges.push({
          id, from, to: task.id, range, number: graph.edges.length, label: '', style: 'solid', weight: 'normal',
        })
      }
    }
  }
}

function clicks(graph: Graph, { model, locate }: GanttTree, ignored: Ignored) {
  const nodes = new Map(graph.nodes.filter((node) => node.declared).map((node) => [node.id, node]))
  for (const { range, ids, href, call } of model.clicks) {
    const targets = placesOf([...ids], model.source, range.start + 'click'.length)
    for (const target of targets) {
      const at = locate(target)
      if (!nodes.has(target.id)) unknownTask(at, target.id, [...nodes.keys()])
      mention(graph, target.id, at)
    }
    if (call) ignore(ignored, 'click callbacks', locate(range))
    if (href !== undefined) {
      // A callback before href can have quoted arguments of its own.
      const after = targets.at(-1)!.end
      const callbackFirst = /^\s*call\b/i.test(model.source.slice(after, range.end))
      const closing = model.source.lastIndexOf('"', range.end - 1)
      const start = callbackFirst ? model.source.lastIndexOf('"', closing - 1) : after
      const url = address(model.source, { start, end: range.end }, locate)
      for (const id of ids) nodes.get(id)!.href = url
    }
  }
}

function settings(graph: GanttGraph, tree: GanttTree, days: ReturnType<typeof daysOff>) {
  const { model, document, locate } = tree
  const { source } = model
  const ignored: Ignored = new Map()
  for (const node of document.children) {
    const { type, range } = node
    if (type === 'Title' && node.id === model.titleAst) {
      const at = trimmed(source, range.start + 'title'.length, range.end)
      graph.title = oneLine(readText(node.text, at, locate).text) || graph.title
    }
    if (type === 'AccTitle' || type === 'AccDescr') addAccessible(graph, { type, range }, source, locate)
    if (node.type !== 'Setting') continue
    const { setting, value } = node
    if (setting === 'axisFormat' || setting === 'tickInterval' ||
        (setting === 'todayMarker' && value.trim() !== 'off'))
      ignore(ignored, setting, locate(range))
    if (setting !== 'excludes' && setting !== 'includes') continue
    const unread = setting === 'excludes' ? days.unread : days.unreadIncludes
    const kind = setting === 'excludes' ? 'unrecognized days in excludes' : 'unrecognized dates in includes'
    for (const word of value.matchAll(/[^,\s]+/g)) {
      if (!unread.includes(word[0].toLowerCase())) continue
      const start = range.end - value.length + word.index
      ignore(ignored, kind, locate({ start, end: start + word[0].length }))
    }
  }
  clicks(graph, tree, ignored)
  graph.warnings = inOrder([...graph.warnings, ...ignoredWarnings(ignored)])
}

/** Include the complete weeks and months at the edges, for either width of the drawing. */
function stretches(plan: Plan, dates: Times[], isOff: (day: number) => boolean) {
  const first = Math.min(...dates.map(({ from }) => from))
  const last = Math.max(...dates.map(({ from, to }) => Math.max(from, to - 1)))
  const start = Math.min(startOfWeek(first, plan.week), startOfMonth(first))
  const end = Math.max(startOfWeek(last, plan.week) + 7 * dayLength, startOfMonth(last, 1))
  const off: NonNullable<Plan['off']> = []
  for (let day = start; day < end; day += dayLength) {
    if (!isOff(day)) continue
    const from = writeDay(day, plan.times)
    const to = writeDay(day + dayLength, plan.times)
    const previous = off.at(-1)
    if (previous?.to === from) previous.to = to
    else off.push({ from, to })
  }
  if (off.length) plan.off = off
}

function calendar(graph: GanttGraph, model: GanttModel, format: DateFormat, range: Span) {
  const { plan } = graph
  if (format.times) plan.times = true
  if (format.without) plan.without = format.without
  if (format.without === 'year') graph.warnings.push({
    code: 'W_DATE', places: [range], repair: 'Write dates as YYYY-MM-DD.',
    message: () => model.dateFormat + ' has no year, so weekends and 29 February are those of the year 2000.',
  })
  if (model.weekday && model.weekday !== 'monday') plan.week = weekdays.indexOf(model.weekday)
  if (model.todayMarker.trim() === 'off') plan.today = false
}

/** Tells whether an edited chart has the dates it had. A new ID renumbers the ones Mermaid makes up. */
function movesNothing(source: string, before: Times[], format: DateFormat) {
  try {
    const tree = parseGantt(source)
    const places = taskPlaces(tree)
    const after = schedule(prepareTasks(tree, places), places, format)
    return after.every(({ from, to }, i) => from === before[i].from && to === before[i].to)
  } catch (error) {
    if (!(error as { diagnostic?: unknown }).diagnostic) throw error
    return false
  }
}

/**
 * Reads a Gantt chart with tasks in source order.
 * @throws A positioned diagnostic for the first problem in the chart, its dates included.
 */
export function readGantt(source: string): GanttGraph {
  const parsed = parseGantt(source)
  const { document, locate } = parsed
  const headerRange = locate(document.children[0].range)
  const places = taskPlaces(parsed)
  if (parsed.model.tasks.every(marker))
    fail('E_UNSUPPORTED', headerRange, 'This chart has no tasks.',
      'Add one, such as Write the plan :write, 2027-01-04, 5d.')
  const model = prepareTasks(parsed, places)
  const tree = { document, locate, model }
  const text = model.dateFormat
  if ([...text].length > formatLimit)
    fail('E_LIMIT', places.format, 'A date format can have up to ' + formatLimit + ' characters.',
      'Shorten the format and write the dates to match.')
  const format = dateFormat(text)
  if ('missing' in format)
    fail('E_UNSUPPORTED', places.format, 'This format has no date or time.', 'Use a format such as YYYY-MM-DD.')
  if ('unknown' in format)
    fail('E_UNSUPPORTED', places.format, 'Relay can’t read ' + format.unknown + ' in a date format.',
      'Use YYYY, MM, DD, HH, mm or ss.')
  const dates = schedule(model, places, format)
  const graph: GanttGraph = {
    ...readPreamble(source, locate), type: 'gantt', direction: 'LR', headerRange,
    idRepair(name) {
      const suggested = taskLine(name, graph, model, places, dates, format)
      return suggested && (movesNothing(suggested.chart, dates, format)
        ? 'Write it as ' + suggested.line
        : 'Give it an ID before its dates, then check that no date moved.')
    },
    statements: document.children.map(({ range }) => ({ range: locate(range), end: range.end })),
    nodes: [], groups: [], edges: [], mentions: [], styles: noStyles(), plan: { tasks: [] },
  }
  calendar(graph, model, format, places.format)
  readTasks(graph, tree, places, dates)
  readSections(graph, tree)
  dependencies(graph, tree, places)
  const days = daysOff(model, format)
  if (model.excludes.length && format.without !== 'date')
    stretches(graph.plan, dates.filter((_, index) => !marker(model.tasks[index])), days.isOff)
  settings(graph, tree, days)
  return graph
}
