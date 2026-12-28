/** Checks the look a published page carries. Every value is one Relay knows, so none can hold CSS or an address. */
import { lookValues, type Look } from '../theme/look.js'
import { oneOf, record, type Rule } from './check.js'

const { print, corners, line, links, paper, font } = lookValues

/** Every choice has to be there. A page with Relay's own look has none of them. */
export const look: Rule<Look> = record({
  print: oneOf(...print), corners: oneOf(...corners), line: oneOf(...line),
  links: oneOf(...links), paper: oneOf(...paper), font: oneOf(...font),
})
