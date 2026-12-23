/** Compares two words by their letters, so a message can name what an author probably meant. */

/** How many letters to add, drop or change to get from one word to the other. */
export function changesBetween(from: string, to: string): number {
  const letters = [...to]
  let row = Array.from({ length: letters.length + 1 }, (_, index) => index)
  for (const [line, letter] of [...from].entries()) {
    const next = [line + 1]
    for (let at = 0; at < letters.length; at++)
      next.push(Math.min(row[at] + Number(letter !== letters[at]), row[at + 1] + 1, next[at] + 1))
    row = next
  }
  return row[letters.length]
}
