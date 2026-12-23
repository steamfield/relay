/** Suggestions for a part that isn't in the view the author named. */
import { changesBetween } from '../source/letters.js'

/** Up to three names within half the letters of the given ID, nearest first. */
export function closest(name: string, names: string[]): string[] {
  const limit = [...name].length / 2
  return names
    .map((id) => ({ id, distance: changesBetween(name, id) }))
    .filter(({ distance }) => distance <= limit)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map(({ id }) => id)
}
