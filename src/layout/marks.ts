/** The size of each mark, and the length of a bar once its links are routed. */
import type { Mark } from '../contract.js'

/** A mark's size where the drawing goes across or down. A bar stands across the flow. */
export function markSize(_mark: Mark, _links: number, _across: boolean): { w: number; h: number } {
  throw new Error('not implemented')
}
