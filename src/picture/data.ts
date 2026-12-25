/** Checks what a picture says in words, for each type. */
import type { PictureData, PictureKind } from '../contract.js'
import { check, Invalid, lines, list, number, oneOf, optional, record, type Rule } from '../payload/check.js'
import { pictureTypes } from './kinds.js'

/** More of something than Relay draws. An author hears about it in the same words as when the source is read. */
export class OverLimit extends Invalid {
  constructor(at: string, message: string, readonly repair: string) {
    super(at, message)
  }
}

function checkMost(count: number, most: number, things: string, at: string) {
  if (count > most) throw new OverLimit(at, `A diagram can have up to ${most} ${things}.`, 'Split the diagram.')
}

/** Counts a list before anything in it is read. */
function atMost<T>(most: number, things: string, rule: Rule<T>, least = 1): Rule<T[]> {
  const read = list(rule, most, least)
  return (raw, at) => {
    if (Array.isArray(raw)) checkMost(raw.length, most, things, at)
    return read(raw, at)
  }
}

type Data<K extends PictureKind> = Extract<PictureData, { kind: K }>

/** It can be empty, and a line break in it is one its author wrote. */
const name = lines(80, true)
const written = lines(80)

const pie: Rule<Data<'pie'>> = record({
  kind: oneOf('pie'),
  showsValues: optional(oneOf(true)),
  slices: atMost(
    pictureTypes.pie.limits.slices, 'slices', record({ name, value: number(0, Number.MAX_VALUE, false) }),
  ),
})

const { series, values, names } = pictureTypes.xychart.limits
const point = record({ x: name, y: optional(number(-Number.MAX_VALUE, Number.MAX_VALUE, false)), label: optional(written) })
const end = number(-Number.MAX_VALUE, Number.MAX_VALUE, false)
/** Two different ends. */
const range: Rule<[number, number]> = (raw, at) => {
  const [from, to] = list(end, 2, 2)(raw, at)
  check(from !== to, at)
  return [from, to]
}
const plot = record({
  kind: oneOf('xychart'),
  isLying: optional(oneOf(true)),
  x: record({ title: name, names: optional(atMost(names, 'names on an axis', name)), range: optional(range) }),
  y: record({ title: name, range: optional(range) }),
  series: atMost(
    series, 'bars and lines',
    record({ type: oneOf('bar', 'line'), name, points: atMost(values, 'values in one series', point) }),
  ),
})

/** An axis has names or numbers. A range has every value in it, and falls only when no bar's length depends on it. */
const xychart: Rule<Data<'xychart'>> = (raw, at) => {
  const data = plot(raw, at)
  const { x, y, series } = data
  check(!x.names || !x.range, at + '.x')
  if (!y.range) return data
  const [from, to] = y.range
  check(from < to || series.every(({ type }) => type === 'line'), at + '.y.range')
  const isInside = (value: number) => value >= Math.min(from, to) && value <= Math.max(from, to)
  check(series.every(({ points }) => points.every(({ y = from }) => isInside(y))), at + '.y.range')
  return data
}

const topicList = record({
  kind: oneOf('mindmap'),
  topics: atMost(pictureTypes.mindmap.limits.topics, 'topics', record({ name, depth: number(0, 60) })),
})
/** One topic is in the middle, and every other one belongs to one before it. */
const mindmap: Rule<Data<'mindmap'>> = (raw, at) => {
  const data = topicList(raw, at)
  for (const [i, { depth }] of data.topics.entries())
    check(i ? depth >= 1 && depth <= data.topics[i - 1].depth + 1 : depth === 0, `${at}.topics[${i}].depth`)
  return data
}

const { sections, periods, events } = pictureTypes.timeline.limits
const period = record({ name, events: atMost(events, 'events', name, 0) })
const sectionList = record({
  kind: oneOf('timeline'),
  runsDown: optional(oneOf(true)),
  sections: atMost(sections, 'sections', record({ name, periods: atMost(periods, 'periods', period, 0) })),
})
const timeline: Rule<Data<'timeline'>> = (raw, at) => {
  const data = sectionList(raw, at)
  const all = data.sections.flatMap((section) => section.periods)
  checkMost(all.length, periods, 'periods', at + '.sections')
  checkMost(all.flatMap((one) => one.events).length, events, 'events', at + '.sections')
  return data
}

const { commits, branches } = pictureTypes.gitGraph.limits
/** No source is long enough for this many. It bounds a view made by hand. */
const mostTags = 1000
const commit = record({
  id: optional(written),
  message: optional(written),
  branch: written,
  tags: atMost(mostTags, 'tags', written, 0),
  merges: optional(written),
  copies: optional(written),
  reversed: optional(oneOf(true)),
  parents: optional(list(number(0, commits - 1), 2)),
  highlighted: optional(oneOf(true)),
})
const commitList = record({
  kind: oneOf('gitGraph'),
  direction: optional(oneOf('TB', 'BT')),
  branches: atMost(branches, 'branches', written),
  commits: atMost(commits, 'commits', commit),
})
const gitGraph: Rule<Data<'gitGraph'>> = (raw, at) => {
  const data = commitList(raw, at)
  checkMost(data.commits.flatMap((one) => one.tags).length, mostTags, 'tags', at + '.commits')
  for (const [i, { branch, merges = branch, parents }] of data.commits.entries()) {
    check([branch, merges].every((one) => data.branches.includes(one)), `${at}.commits[${i}].branch`)
    if (!parents) continue
    const isOrdered = i > 0 && parents.every((parent) => parent < i) && new Set(parents).size === parents.length
    check(isOrdered, `${at}.commits[${i}].parents`)
  }
  return data
}

const rules: Record<PictureKind, Rule<PictureData>> = { pie, xychart, mindmap, timeline, gitGraph }

/** Returns the rule for what one type says. It counts what `limits` in `kinds.ts` counts. */
export const dataRule = (kind: PictureKind): Rule<PictureData> => rules[kind]
