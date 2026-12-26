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

const systems = ['flowchart', 'sequence', 'state', 'er', 'class'] as const
const parts = [...systems, 'gantt'] as const
const all = [...parts, 'picture'] as const
const stories = ['flowchart', 'sequence', 'state'] as const

/** Every command, in the order an author usually writes them. */
export const commandHelp: readonly CommandHelp[] = [
  {
    name: 'relay', types: all, form: '%%@relay 1',
    summary: 'Put this first to turn on Relay commands.',
  },
  {
    name: 'view', types: all, form: '%%@view <path> ["<title>"]',
    summary: 'Name this diagram or give the path to the part it opens inside.',
  },
  {
    name: 'summary', types: all, form: '%%@summary "<description>"',
    summary: 'Tell readers what the diagram shows.',
  },
  {
    name: 'legend', types: systems, form: '%%@legend <color> "<meaning>"',
    summary: 'Explain what a named color means.',
  },
  {
    name: 'legend', types: ['gantt'], form: '%%@legend <color> "<meaning>"',
    summary: 'A legend needs named colors, which a Gantt chart lacks.',
  },
  {
    name: 'kind', types: ['flowchart', 'sequence'], form: '%%@kind <part> <kind>',
    summary: 'Give a part a symbol for its role.',
  },
  {
    name: 'subtitle', types: parts, form: '%%@subtitle <part> "<text>"',
    summary: 'Add a line under the name of a part.',
  },
  {
    name: 'rows', types: ['flowchart'], form: '%%@rows <part> <neighbor> ...',
    summary: 'Show the status of selected neighbors on this part.',
  },
  {
    name: 'same', types: systems, form: '%%@same <part> <path>',
    summary: 'Identify this part as one already drawn in an earlier diagram.',
  },
  {
    name: 'changes', types: ['gantt'], form: '%%@changes <task> <path> ...',
    summary: 'List the parts of a system this task changes.',
  },
  {
    name: 'poster', types: stories, form: '%%@poster <step>',
    summary: 'Show the end of this step before the reader presses Play.',
  },
  {
    name: 'step', types: stories, form: '%%@step <id> "<caption>" [for <duration>ms]',
    summary: 'Start a step and tell readers what happens.',
  },
  {
    name: 'take', types: ['sequence'], form: '%%@take',
    summary: 'Play this branch of the sequence.',
  },
  {
    name: 'send', types: ['flowchart'], form: '%%@send <from> -> <to> [via <link>] ["<message>" [<tone>]]',
    summary: 'Send a message along a link between two parts.',
  },
  {
    name: 'send', types: ['state'], form: '%%@send <from> -> <to> ["<arrow text>"]',
    summary: 'Follow an arrow to the next state.',
  },
  {
    name: 'then', types: ['flowchart', 'state'], form: '%%@then',
    summary: 'Wait for the current sends to finish before continuing this step.',
  },
  {
    name: 'owner', types: ['flowchart'], form: '%%@owner <resource> <holder> | -',
    summary: 'Show who holds a resource or use a dash to release it.',
  },
  {
    name: 'state', types: ['flowchart', 'sequence'], form: '%%@state <part> <state> ["<detail>"]',
    summary: 'Show the current status of a part.',
  },
]
