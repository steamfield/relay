/** What Relay changes in the axes of an XY chart before Mermaid draws it, and what an axis can't have. */
import type { XyChartAxisNode, XyChartDocument } from '@mermaid-js/diagram-xychart/language'
import { hiddenMark, pictureTypes } from '../../../picture/kinds.js'
import { fail } from '../../syntax.mjs'
import type { Locate, Range } from '../parse.js'
import { checkCount, trimmed } from '../reading.js'

/** @throws A positioned diagnostic at a name too many, or at a range without a length. */
export function checkAxes(axes: XyChartAxisNode[], locate: Locate) {
  const most = pictureTypes.xychart.limits.names
  for (const { categories, data } of axes) {
    if (categories && categories.length > most)
      checkCount(categories.length, most, 'names on an axis', locate(categories[most].range))
    if (data && Number(data.min) === Number(data.max))
      fail('E_SYNTAX', locate(data.range), 'This axis starts and ends at ' + data.min + '.', 'Write a range such as 0 --> 100.')
  }
}

/**
 * Puts the axes above the bars and lines, which Mermaid otherwise places before it knows the axis.
 *
 * @param drawn - The source with everything but the header, the axes and the series blanked.
 */
export function axesFirst(drawn: string, { children }: XyChartDocument): string {
  const written = (type: string) =>
    children.filter((node) => node.type === type).map(({ range }) => drawn.slice(range.start, range.end).trim())
  return [...written('Header'), ...written('Axis'), ...written('Plot')].join('\n')
}

/**
 * Makes every name on an axis different, because Mermaid draws two bars with the same name at one place. Each repeat
 * gets one more character that nobody sees before its end, and `adjustXyChart` takes them out of the drawing.
 */
export function withDifferentNames(drawn: string, axis: XyChartAxisNode | undefined): string {
  const names = (axis?.categories ?? []).map(({ text, quoted, range }) => ({ written: text.trim(), quoted, range }))
  // An author can write that character too.
  const own = new Set(names.map(({ written }) => written))
  const taken = new Set<string>()
  const changes: { range: Range; name: string }[] = []
  for (const { written, quoted, range } of names) {
    // Mermaid reads Markdown only when a backtick is last, and takes this character only between quotes.
    const end = quoted && written.endsWith('`') ? written.length - 1 : written.length
    let name = written
    for (let marks = 1; taken.has(name) || (marks > 1 && own.has(name)); marks++)
      name = written.slice(0, end) + hiddenMark.repeat(marks) + written.slice(end)
    taken.add(name)
    if (name !== written) changes.push({ range: trimmed(drawn, range.start, range.end), name: `"${name}"` })
  }
  // From the last one back, so that no place moves before it's used.
  return changes.reduceRight(
    (source, { range, name }) => source.slice(0, range.start) + name + source.slice(range.end), drawn)
}
