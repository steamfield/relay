/** Mermaid's rules for names that an author can write without quotes. */
import { classLanguage } from '@mermaid-js/diagram-class/language'
import { erLanguage } from '@mermaid-js/diagram-er/language'
import { flowchartLanguage } from '@mermaid-js/diagram-flowchart/language'
import { stateLanguage } from '@mermaid-js/diagram-state/language'
import type { DiagramType } from '../../contract.js'
import { parseClass, parseEr, parseGantt, parseSequence } from './parse.js'

/** Gives a class name backticks when it needs them outside a quoted list. */
export const spellClassId = (id: string) => classLanguage.isValidId(id, 'class') ? '`' + id + '`' : id

function classRefusal(id: string, namespace: boolean, styled: boolean) {
  if (id.includes('`') || !id.trim()) return 'Choose a name without backticks.'
  if (namespace && id.includes('.')) return 'A dot would create another namespace.'
  const written = spellClassId(id)
  if (written === id) return
  if (styled) return 'A style line needs a name without backticks.'
  const statement = namespace ? 'namespace ' + written + ' {\nclass A\n}' : 'class ' + written
  const { model } = parseClass('classDiagram\n' + statement)
  const parts = namespace ? model.namespaces : model.classes
  if (parts.length !== 1 || parts[0].id !== id) return 'Mermaid cannot use this name even in backticks.'
}

/** Quotes a table or subgraph name that Mermaid would otherwise read as syntax. */
export const spellErId = (id: string) => erLanguage.isValidId(id, 'entity') ? '"' + id + '"' : id

/**
 * Returns why Mermaid would read a name as something else. Before ` as ` or `@{`, a participant's name
 * can't have a space, so say when it is `aliased`. A state named in a `class` or `style` line is `styled`, and
 * Mermaid allows only letters, digits and `_` there.
 *
 * @throws An error with a diagnostic when the diagram syntax is invalid.
 */
export function refusal(
  id: string,
  type: DiagramType = 'flowchart',
  kind: 'node' | 'group' = 'node',
  { aliased = false, styled = false } = {},
) {
  if (type === 'flowchart') return flowchartLanguage.isValidId(id, 'node')
  if (!id || !id.isWellFormed() || /\p{Cc}/u.test(id)) return 'Expected a name on one line.'
  if (type === 'gantt') {
    if (/\s/.test(id)) return 'A task ID can’t have a blank in it.'
    const { model } = parseGantt('gantt\nTask :' + id + ', 2027-01-04, 1d')
    const task = model.tasks[0]
    if (task?.fields.length !== 3 || task.id !== id) return 'Mermaid reads part of this task ID as syntax.'
    return
  }
  if (type === 'class') return classRefusal(id, kind === 'group', styled)
  if (type === 'er') {
    const written = spellErId(id)
    if (written === id) return
    if (styled) return 'A class or style line needs a name without quotes.'
    const { model } = parseEr('erDiagram\n' + written)
    if (model.entities.length !== 1 || model.entities[0].name !== id || !id.trim())
      return 'Mermaid cannot use this name even in quotes.'
    return
  }
  if (type === 'state') {
    const reason = stateLanguage.isValidId(id, 'state')
    return !styled && reason?.includes('cannot be named in `class` or `style`') ? undefined : reason
  }
  if (kind === 'group') {
    const { document } = parseSequence(`sequenceDiagram\nbox ${id}\nparticipant P\nend`)
    const box = document.children[1]
    if (box?.type !== 'Box' || box.label !== id) return 'Mermaid reads part of this box name as syntax.'
    return
  }
  // A name that works in a declaration can still start a note or change the arrow of a message.
  const { document } = parseSequence(`sequenceDiagram\nparticipant ${id}${aliased ? ' as P' : ''}\n${id}->>${id}: Check`)
  const [, part, message] = document.children
  if (
    part?.type !== 'Participant' ||
    part.name !== id ||
    message?.type !== 'Message' ||
    message.from !== id ||
    message.to !== id
  )
    return 'Mermaid cannot use this name in both a declaration and a message.'
}
