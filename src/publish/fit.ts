/** Tells an author that a drawing lost its direction or outgrew its column, and what to change. */
import { oneLine, type Diagnostic, type View } from '../contract.js'
import type { Fit, Saving } from '../layout/fit.js'
import type { ParsedView } from '../source/index.js'

/** Roughly how much narrower a part gets for each character taken off its longest line. */
const CHARACTER = 8

/** With fewer parts than this, a drawing has nothing to put into another one. */
const FEW = 8

/** How many parts a warning suggests shortening. */
const SUGGESTIONS = 3

function shorten(view: View, savings: Saving[], labels: number, extra: number, upright: string) {
  const most = savings.reduce((sum, { saves }) => sum + saves, labels)
  if (most < extra)
    return 'It has to lose ' + extra + ' px, more than shorter text can save. ' +
      (view.nodes.length < FEW ? 'Take a step out of its longest path' : 'Move some of its parts into a diagram of their own') +
      ', or write it as ' + upright + '.'
  const step = (labels ? 'Shorten its link labels (up to ' + labels + ' px). Or t' : 'T') + 'ake a step out of its longest path.'
  if (!savings.length) return 'It has to lose ' + extra + ' px. ' + step
  const names = new Map(view.nodes.map((n) => [n.id, oneLine(n.label)]))
  const parts = savings.slice(0, SUGGESTIONS).map(({ id, saves }) => names.get(id) + ' (up to ' + saves + ' px)')
  return (
    'To save ' +
    extra +
    ' px, shorten a name or subtitle, at about ' +
    CHARACTER +
    ' px a character: ' +
    parts.join(', ') +
    '. Or ' +
    step[0].toLowerCase() +
    step.slice(1)
  )
}

/** Returns the warning for a view, or nothing when it fits or its author never opted in to Relay. */
export function fitWarning(view: ParsedView, fit: Fit, width: number): Diagnostic | undefined {
  if (fit.kind === 'fits' || !view.actions.some(({ name }) => name === 'relay')) return
  const title = view.title || 'This diagram'
  const sideways = view.direction === 'RL' ? 'right to left' : 'left to right'
  const warning = (code: string, message: string, repair: string): Diagnostic => ({
    code,
    severity: 'warning',
    message,
    repair,
    range: view.pathRange ?? view.range,
  })
  if (fit.kind === 'wide')
    return warning(
      'W_WIDE',
      title + ' is ' + fit.width + ' px wide and its column has ' + width + ', so readers have to scroll.',
      view.picture ? 'Shorten its names, or split it into two diagrams.' : 'Move some of its parts into a diagram of their own.',
    )
  const upright = view.type ? 'direction TB' : 'flowchart TB'
  // Tables that had to turn can still have several side by side.
  const isTables = view.type === 'er' || view.type === 'class'
  const turned =
    title + ' is written ' + sideways + (isTables ? ' but couldn’t be drawn that way.' : ' but drawn top to bottom.')
  if (fit.kind === 'crowded')
    return warning(
      'W_FOLD',
      turned + ' It has ' + view.nodes.length + ' parts, too many for one row of columns.',
      'Move some of them into diagrams of their own, or write it as ' + upright + '.',
    )
  if (fit.needs === undefined)
    return warning(
      'W_FOLD',
      turned + ' Nothing ' + sideways + ' worked in a ' + width + ' px column.',
      'Give it a wider column, take out a link or a part, or write it as ' + upright + '.',
    )
  return warning(
    'W_FOLD',
    turned + ' It needs ' + (fit.atLeast ? 'at least ' : '') + fit.needs + ' px and its column has ' + width + '.',
    shorten(view, fit.savings, fit.labels, fit.needs - width, upright),
  )
}
