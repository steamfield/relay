/** What Relay changes in the axes of an XY chart before reading the values, and what an axis can't have. */
import type { XyChartAxisNode, XyChartDocument } from '@mermaid-js/diagram-xychart/language'
import { pictureTypes } from '../../../picture/kinds.js'
import { fail } from '../../syntax.mjs'
import type { Locate } from '../parse.js'
import { checkCount } from '../reading.js'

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
 * @param code - The source with settings and comments blanked.
 */
export function axesFirst(code: string, { children }: XyChartDocument): string {
  const written = (type: string) =>
    children.filter((node) => node.type === type).map(({ range }) => code.slice(range.start, range.end).trim())
  return [...written('Header'), ...written('Axis'), ...written('Plot')].join('\n')
}
