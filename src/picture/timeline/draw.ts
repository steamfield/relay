/** Draws a timeline: periods along a line, with what happened in each. */
import type { DrawPicture } from '../drawing/contract.js'
import { across } from './across.js'
import { down } from './down.js'
import { markup } from './markup.js'

/**
 * Draws a timeline across the page when the periods fit and its direction allows it.
 * @throws {Error} For another kind of picture.
 */
export const drawTimeline: DrawPicture = (picture, { width, mode }) => {
  const { data } = picture
  if (data.kind !== 'timeline') throw new Error('Expected a timeline.')
  const horizontal = mode === 'wide' && !data.runsDown ? across(data.sections, width) : undefined
  return markup(picture, horizontal ?? down(data.sections, width))
}
