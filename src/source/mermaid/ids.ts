/** Mermaid's rules for names that an author can write without quotes. */
import { erLanguage } from '@mermaid-js/diagram-er/language'
import { flowchartLanguage } from '@mermaid-js/diagram-flowchart/language'
import { stateLanguage } from '@mermaid-js/diagram-state/language'
import type { DiagramType } from '../../contract.js'
import { parseEr, parseSequence } from './parse.js'

/** Quotes a table or subgraph name that Mermaid would otherwise read as syntax. */
export const spellErId = (id: string) => erLanguage.isValidId(id, 'entity') ? '"' + id + '"' : id

/**
 * Returns why Mermaid would read a name as something else. Before ` as ` or `@{`, a participant's name
 * can't have a space, so say when it is `aliased`. A state named in a `class` or `style` line is `styled`, and
 * Mermaid allows only letters, digits and `_` there.
 *
 * @throws An error with a diagnostic when the sequence or ER syntax is invalid.
 */
export function refusal(
  id: string,
  type: DiagramType = 'flowchart',
  kind: 'node' | 'group' = 'node',
  { aliased = false, styled = false } = {},
) {
  if (type === 'flowchart') return flowchartLanguage.isValidId(id, 'node')
  if (!id || !id.isWellFormed() || /\p{Cc}/u.test(id)) return 'Expected a name on one line.'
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
