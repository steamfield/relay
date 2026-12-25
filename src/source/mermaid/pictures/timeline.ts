/** Reads a timeline, including periods before the first named section. */
import { parseTimeline, type TimelineStatementNode } from '@mermaid-js/diagram-timeline/language'
import type { PictureData } from '../../../contract.js'
import { pictureTypes } from '../../../picture/kinds.js'
import { fail } from '../../syntax.mjs'
import { checkSyntax, codeOf, locator, type Locate } from '../parse.js'
import { pictureText } from '../picture-labels.js'
import { checkCount, trimmed } from '../reading.js'
import { commonRepair } from '../repairs.js'
import { readSettings } from '../settings.js'
import { only, pictureGraph, placed, type PictureReader } from './graph.js'

type WithText = Exclude<TimelineStatementNode, { type: 'Header' }>
type Sections = Extract<PictureData, { kind: 'timeline' }>['sections']
const limits = pictureTypes.timeline.limits

/** Only a pair of quotes around backticks marks Markdown. Plain quotes are part of the name. */
function label(code: string, node: WithText, locate: Locate, ignored: Set<string>) {
  const { start, end } = trimmed(code, node.range.end - node.text.length, node.range.end)
  const text = node.text.trim()
  const markdown = /^"`[^`]*`"$/.test(text)
  return pictureText({
    text: markdown ? text.slice(2, -2) : text, markdown,
    range: locate(markdown ? { start: start + 2, end: end - 2 } : { start, end }),
  }, ignored)
}

/**
 * Groups periods in source order. An event can refer back past a section to the preceding period.
 * @throws {Error} With a diagnostic at the first section, period or event over its limit.
 */
function readSections(code: string, statements: TimelineStatementNode[], locate: Locate, ignored: Set<string>) {
  const sections: Sections = []
  const periods: Sections[number]['periods'] = []
  let events = 0
  for (const node of statements) {
    const at = locate(trimmed(code, node.range.start, node.range.end))
    if (node.type === 'Section') {
      checkCount(sections.length + 1, limits.sections, 'sections', at)
      sections.push({ name: label(code, node, locate, ignored), periods: [] })
    } else if (node.type === 'Period') {
      checkCount(periods.length + 1, limits.periods, 'periods', at)
      if (!sections.length) sections.push({ name: '', periods: [] })
      const period = { name: label(code, node, locate, ignored), events: [] }
      periods.push(period)
      sections.at(-1)!.periods.push(period)
    } else if (node.type === 'Event') {
      checkCount(++events, limits.events, 'events', at)
      periods[node.period!].events.push(label(code, node, locate, ignored))
    }
  }
  return sections
}

/** Timelines. */
export const timeline: PictureReader = {
  header: /^timeline(?=[\s;]|$)/, name: 'timeline', called: 'a timeline', admitted: true,
  read(source) {
    const locate = locator(source)
    const code = codeOf(source)
    const { ast, model, diagnostics } = parseTimeline(source)
    const header = ast.children.find(({ type }) => type === 'Header')?.range
    checkSyntax(source, code, locate, placed(diagnostics, header), (issue) =>
      commonRepair(issue) ?? 'Write a period and its events, as in 2027 : First order.')
    if (!model.periods.length)
      fail('E_UNSUPPORTED', locate(header!), 'This timeline has no periods.',
        'Add a line such as 2027 : First order.')
    const settings = readSettings('timeline', source, locate)
    const ignored = new Set<string>()
    const drawn = ast.children.filter(({ type }) => type === 'Section' || type === 'Period' || type === 'Event')
    const sections = readSections(code, drawn, locate, ignored)
    const title = ast.children.findLast((node) => node.type === 'Title')
    return pictureGraph({
      source, header: header!, statements: ast.children, locate, settings, ignored, warnings: [],
      title: title?.type === 'Title' ? label(code, title, locate, ignored) : '',
      data: { kind: 'timeline', ...(model.direction === 'TD' && { runsDown: true }), sections },
      drawn: only(code, [header!, ...drawn.map(({ range }) => range)]),
    })
  },
}
