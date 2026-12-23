/** Finds the names an author probably meant, so a message can offer them. */

/** Comparing takes the product of both lengths, and nobody mistypes a name this long by a letter or two. */
const longest = 80

/** How many letters to add, drop or change to get from one word to the other. */
function changesBetween(from: string[], letters: string[]): number {
  let row = Array.from({ length: letters.length + 1 }, (_, index) => index)
  for (const [line, letter] of from.entries()) {
    const next = [line + 1]
    for (let at = 0; at < letters.length; at++)
      next.push(Math.min(row[at] + Number(letter !== letters[at]), row[at + 1] + 1, next[at] + 1))
    row = next
  }
  return row[letters.length]
}

/** Up to three names within half the letters of the given one, nearest first. */
export function closest(name: string, names: string[]): string[] {
  const letters = [...name]
  if (letters.length > longest) return []
  return names
    .map((id) => ({ id, other: [...id] }))
    .filter(({ other }) => other.length <= longest)
    .map(({ id, other }) => ({ id, distance: changesBetween(letters, other) }))
    .filter(({ distance }) => distance <= letters.length / 2)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map(({ id }) => id)
}
