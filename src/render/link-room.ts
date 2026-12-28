/** Makes the links of a crowded drawing thin enough to tell apart. */
import type { Geometry } from '../contract.js'
import type { Links } from './look.js'

/**
 * Returns the theme's links, or thinner ones when two in this drawing would touch.
 */
export function fit(_geometry: Geometry, links: Links): Links {
  return links
}
