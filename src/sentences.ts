/** Puts names and numbers into the sentences Relay writes, wherever it writes them. */

/** Joins names the way a sentence does: "Payments, Orders and Email". */
export const joined = (names: readonly string[], word: 'and' | 'or' = 'and') =>
  names.length > 1 ? names.slice(0, -1).join(', ') + ' ' + word + ' ' + names.at(-1) : names.join()

/** Counts things: "1 value", "3 values". The word is one that only takes an s. */
export const counted = (count: number, word: string) => count + ' ' + word + (count === 1 ? '' : 's')
