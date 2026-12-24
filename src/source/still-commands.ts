/** The commands a diagram without a story can use. */
import type { Span } from '../contract.js'
import { fail } from './syntax.mjs'

/**
 * Explains why a command can't apply before checking its arguments.
 * @throws A positioned diagnostic for a story command or a setting for another type of diagram.
 */
export function refuseStillCommand(
  _row: string, name: string, span: (at: number, size: number) => Span, plan = false,
) {
  const at = span(3, name.length)
  if (['step', 'send', 'then', 'poster', 'state'].includes(name))
    fail(
      'E_UNSUPPORTED', at, 'Nothing happens in this diagram, so it has no steps.',
      'Put the step in a flowchart, a sequence or a state diagram.',
    )
  if (['kind', 'rows', 'owner', 'take'].includes(name) || (plan && name === 'same'))
    fail('E_UNSUPPORTED', at, 'This diagram can’t use %%@' + name + '.', 'Remove this command.')
}

/**
 * Explains why a command can't apply to a picture, which has no parts to name.
 * @throws A positioned diagnostic for anything but the marker, the path and the summary.
 */
export function refusePictureCommand(row: string, name: string, span: (at: number, size: number) => Span) {
  refuseStillCommand(row, name, span)
  if (!['relay', 'view', 'summary'].includes(name))
    fail('E_UNSUPPORTED', span(3, name.length), 'This diagram can’t use %%@' + name + '.', 'Remove this command.')
}
