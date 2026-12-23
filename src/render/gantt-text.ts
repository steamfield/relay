/** The text version of a Gantt chart: each section with its tasks, their dates and what they wait for. */
import { insideText, oneLine, type Part, type View } from '../contract.js'
import { dayLength, readDay, spanOf } from '../plan-dates.js'
import { changesWords, dateWords, markWords, waitingWords } from '../plan-words.js'

/** One sentence for the plan, one for each task and one for its markers, in that order and as plain text. */
export interface PlanText {
  /** "This plan runs from 4 to 25 January 2027." */
  opening: string
  /** `name` is left out for the tasks before the first section. */
  sections: { name?: string; tasks: string[] }[]
  /** "Marked on the plan: Summer sale, 1 July." */
  markers?: string
}

function openingOf(plan: NonNullable<View['plan']>) {
  const span = spanOf(plan.tasks, plan)
  const words = dateWords(span, plan, { year: true })
  const isMoment = span.from === span.to
  const isOneDay = plan.times
    ? span.from.slice(0, 10) === span.to.slice(0, 10)
    : readDay(span.to)! - readDay(span.from)! === dayLength
  if (plan.without === 'date') return `This plan ${isMoment ? 'is at' : 'runs from'} ${words}.`
  return `This plan ${isOneDay ? 'is on' : 'runs from'} ${words}.`
}

/** Says one task: "Cut over, 25 January, key date, after Move to the new card provider." */
function taskSentence(view: View, part: Part, names: Map<string, string>) {
  const plan = view.plan!
  const task = plan.tasks.find(({ id }) => id === part.id)!
  const { status, milestone, critical, changes } = task
  const waitsFor = view.edges.filter(({ to }) => to === part.id).map(({ from }) => names.get(from)!)
  const facts = [
    names.get(part.id),
    part.subtitle,
    dateWords(task, plan),
    status && markWords[status],
    milestone && markWords.milestone,
    !status && !milestone && markWords.later,
    critical && markWords.critical,
    waitsFor.length && waitingWords(waitsFor),
    part.inside && insideText(part.inside),
  ].filter(Boolean).join(', ')
  return facts + '.' + (changes ? ` ${changesWords(changes)}.` : '')
}

/** Writes the text version of a view that has a plan. */
export function planText(view: View): PlanText {
  const { nodes, groups } = view
  const plan = view.plan!
  const names = new Map(nodes.map(({ id, label }) => [id, oneLine(label)]))
  const say = (parts: Part[]) => parts.map((part) => taskSentence(view, part, names))
  const loose = nodes.filter(({ id }) => !groups.some((group) => group.nodes.includes(id)))
  const sections = groups.map((group) => ({
    name: oneLine(group.label),
    tasks: say(nodes.filter(({ id }) => group.nodes.includes(id))),
  }))
  const marked = (plan.markers ?? []).map(({ label, at }) => `${oneLine(label)}, ${dateWords({ from: at, to: at }, plan)}`)
  return {
    opening: openingOf(plan),
    sections: [...(loose.length ? [{ tasks: say(loose) }] : []), ...sections],
    ...(marked.length && { markers: `Marked on the plan: ${marked.join('; ')}.` }),
  }
}
