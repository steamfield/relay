/** Turns a `dateFormat` into a strict reader and a writer. Mermaid guesses at a date that doesn't match. */

export interface DateFormat {
  /** Whether the format has a time of day. */
  times: boolean
  without?: 'year' | 'date'
  /** Gives milliseconds in UTC, or nothing when the text doesn't match all of the format or the date doesn't exist. */
  read(text: string): number | undefined
  /** Writes a time the way the author has to, for a repair. */
  write(time: number): string
}

/** Reads a format, or says which part of it Relay can't read. */
export function dateFormat(format: string): DateFormat | { unknown: string } {
  throw new Error('not implemented')
}
