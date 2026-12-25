/** Works out what can be typed at one place in a document. Never edits it. */

/** One thing an author can put at the cursor. */
export interface Completion {
  label: string
  /** The text to write in place of `range`, quoted already when an ID needs it. */
  text: string
  kind: 'command' | 'part' | 'step' | 'view' | 'link' | 'value'
  /** The name a reader sees, or what a command does. */
  detail?: string
  /** The offsets of what was typed so far. */
  range: { start: number; end: number }
}

/**
 * Lists what fits at an offset inside a `%%@` line, best first. It reads the rest of the diagram even when
 * the line itself isn't finished. Empty outside a diagram, in prose, and where only free text fits.
 */
export function completionsAt(_markdown: string, _offset: number): Completion[] {
  return []
}
