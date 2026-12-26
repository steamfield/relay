/** Explains the `%%@` command at one place in a document. */
import { commandHelp } from './commands.js'
import { commandAt } from './cursor.js'
import type { CommandHelp } from './commands.js'

/** What a command does, and where it's written. */
export interface Explanation extends CommandHelp {
  /** The offsets of the command's name, with its `%%@`. */
  range: { start: number; end: number }
}

/** Returns the help for the command whose name is at an offset, or nothing when there is none. */
export function explainAt(markdown: string, offset: number): Explanation | undefined {
  const command = commandAt(markdown, offset)
  if (!command || offset >= command.range.end) return
  const help = commandHelp.find(({ name, types }) => name === command.name && types.includes(command.type))
  if (help) return { ...help, range: command.range }
}
