/** Says what each `%%@` command is for, for tools that help someone write one. Data only. */
import type { DiagramType } from '../contract.js'

/** One command as an author writes it. */
export interface CommandHelp {
  /** The word after `%%@`. */
  name: string
  /** How it's written, with words in angle brackets for what the author fills in. */
  form: string
  /** One sentence on what it does, for someone who has never used Relay. */
  summary: string
  /** The types of diagram that take it. */
  types: readonly DiagramType[]
}

/** Every command, in the order an author usually writes them. */
export const commandHelp: readonly CommandHelp[] = []
