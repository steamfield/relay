/** Mermaid's own rule for an ID in a flowchart. */
import { flowchartLanguage } from '@mermaid-js/diagram-flowchart/language'

/** Returns why Mermaid refuses an ID, or undefined when it can be written in a graph without quotes. */
export const refusal = (id: string): string | undefined => flowchartLanguage.isValidId(id, 'node')
