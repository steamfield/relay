/** Says in Relay's words how to fix what Mermaid's parsers refuse. */
import type { parseFlowchart } from '@mermaid-js/diagram-flowchart/language'

export type Problem = ReturnType<typeof parseFlowchart>['diagnostics'][number]

/** Repairs for problems where Mermaid doesn't say what it expected, or where Relay takes less. */
const repairs = new Map([
  ['UNEXPECTED_END', 'Remove end, or add a subgraph above it.'],
  ['UNCLOSED_SUBGRAPH', 'Add end after its members.'],
  ['UNCLOSED_STRING', 'Add a closing quote.'],
  ['UNCLOSED_FRONT_MATTER', 'Add a line with --- after it.'],
  ['UNKNOWN_DIRECTION', 'Use flowchart LR or another supported direction.'],
])
/** Mermaid's words for what it expected, where a person needs simpler ones. */
const wording = new Map([
  ['a line break or `;`', 'a line break'],
  ['`graph` or `flowchart`', 'a first line such as flowchart LR'],
])
/** What Mermaid would take, but no help to someone fixing a Relay diagram. */
const unhelpful = /^(?:the end of the text|a statement such as .*)$/

/** Writes what to do about a problem in a flowchart, given the text it's at. */
export function graphRepair({ code, expected = [] }: Problem, found: string) {
  const known = repairs.get(code)
  if (known) return known
  const choices = expected
    .filter((choice) => !unhelpful.test(choice))
    .map((choice) => (wording.get(choice) ?? choice).replaceAll('`', ''))
  const closing = choices.find((choice) => choice !== 'label text')
  if (code === 'UNCLOSED' && closing) return 'Add ' + closing + ' to close it.'
  if (choices.includes('label text')) {
    if (found.startsWith('"')) return 'Put the quotes around the whole label, or take them out.'
    if (/^[()[\]{}]/.test(found)) return 'Put the label in double quotes, as in a["Pay (card)"].'
  }
  if (choices[0] === 'a line break' && /^[-=.<~]/.test(found)) return 'Use a --> b, a -.-> b or a ==> b.'
  return choices.length ? 'Add ' + choices.join(' or ') + '.' : 'Correct or remove this text.'
}

const sequenceRepairs = new Map([
  ['UNEXPECTED_END', 'Remove end, or open a block above it.'],
  ['UNCLOSED_BLOCK', 'Add end below what belongs in it.'],
  ['SEQUENCE_PARTICIPANT_DATA', 'Use settings such as @{ "type": "queue" }.'],
  ['SEQUENCE_INACTIVE', 'Remove it, or activate the participant above it.'],
  ['SEQUENCE_CREATE_MESSAGE', 'Put it right above the first message to the participant.'],
  ['SEQUENCE_DESTROY_MESSAGE', 'Put it right above the last message of the participant.'],
])

export function sequenceRepair(problem: Problem) {
  const known = sequenceRepairs.get(problem.code)
  if (known) return known
  if (problem.code === 'UNEXPECTED' && problem.expected?.length)
    return 'Add ' + problem.expected.join(' or ').replaceAll('`', '') + '.'
  return 'Correct or remove this sequence statement.'
}

export function stateRepair({ code }: Problem, found: string) {
  if (code === 'UNCLOSED_COMPOSITE') return 'Add } after the last state in this group.'
  if (code === 'COMPOSITE_DESCRIPTION') return 'Keep one description for the composite state.'
  if (found.startsWith('"')) return 'Give the state a name with state "Waiting" as W and use W in links.'
  if (found === '-') return 'Write a transition as a --> b.'
  return 'Correct or remove this state diagram statement.'
}

export function erRepair(problem: Problem, found: string) {
  const { code, message, expected = [] } = problem
  if (code === 'UNCLOSED_BLOCK') return 'Add } after the last field.'
  if (expected.includes('`]`')) return 'Put the name in quotes, as in a["Customer order"].'
  if (message.includes('`subgraph <id> [title]`'))
    return 'Put the title of a group in brackets, as in subgraph g["Goods"].'
  if (found.startsWith('"') && expected.some((text) => text.startsWith('a label')))
    return 'Add a closing quote.'
  if (message.includes('write a relationship as') || /^[-=.]/.test(found))
    return 'Write a relationship as a ||--o{ b : has.'
  if (expected.includes('an attribute type or name'))
    return 'Write a field as int id, with no spaces in the type, as in decimal(10,2) price.'
  if (expected.includes('an entity name')) return 'Correct this line, or start it with the name of a table.'
  return graphRepair(problem, found)
}

export function classRepair({ code, expected }: Problem, found: string) {
  if (code === 'UNCLOSED_BODY' || code === 'UNCLOSED_NAMESPACE') return 'Add } to close the block.'
  if (code === 'UNKNOWN_CLASS') return 'Declare the class before giving it an annotation.'
  if (expected?.includes('a namespace')) return 'Put it after the namespace.'
  if (code === 'UNCLOSED_STRING') return 'Add a closing quote.'
  if (code === 'UNEXPECTED') {
    if (found.startsWith(':') && expected?.includes('a line break'))
      return 'Put a member with a colon inside braces, as in class Order { total: Money }.'
    if (expected?.includes('a quoted string')) return 'Put the words in quotes.'
    if (expected?.includes('a class name')) return 'Put the name of a class here.'
    if (expected?.some((text) => text.startsWith('a relationship')))
      return 'Write a relationship as A --> B or A <|-- B.'
    if (expected?.some((text) => text.startsWith('a style'))) return 'Add a style such as fill:#f9f.'
  }
  return 'Correct or remove this class diagram statement.'
}

/** Gives a repair for a statement Mermaid can't read in a Gantt chart. */
export function ganttRepair({ code, expected }: Problem): string {
  if (expected?.some((text) => text.startsWith('task data')))
    return 'Put a colon before the dates, as in Write the plan :write, 2027-01-04, 5d.'
  return repairs.get(code) ?? 'Correct or remove this Gantt chart statement.'
}

/** Gives a repair for a statement Mermaid can't read in a pie chart. */
export function pieRepair({ code, expected }: Problem): string {
  if (expected?.some((text) => text.startsWith('`:` and')))
    return 'Put a colon before the value, as in "Late parcel" : 42.'
  if (expected?.some((text) => text.startsWith('a value'))) return 'Write a value such as 42 or 3.5.'
  return repairs.get(code) ?? 'Write each slice on its own line, as in "Late parcel" : 42.'
}
