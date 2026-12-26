/** Finds the Mermaid fences Relay answers for. Loaded with the first Markdown preview, because it brings the parsers. */
import { createHash } from 'node:crypto'
import { compileDocument } from '@steamfield/relay/markdown'

/**
 * Says which fences Relay draws or explains. Any other stays with VS Code's own Mermaid: a type Relay doesn't
 * know, and an ordinary diagram it can't read.
 *
 * @returns The first line of each fence, counted from 1, and a key that changes when a drawing could.
 */
export function fences(text) {
  const document = compileDocument(text, { mode: 'warn' })
  if (!document.ok) return { lines: new Set(), key: '' }
  const { blocks } = document.value
  const ours = blocks.filter(({ disposition }) => ['selected', 'error'].includes(disposition))
  // A notice names lines, so it's out of date as soon as its fence moves.
  const broken = ours.some(({ disposition }) => disposition === 'error')
  const drawn = broken ? text : JSON.stringify(blocks.map(({ body, adjacent }) => [body, adjacent]))
  return {
    lines: new Set(ours.map(({ range }) => range.line)),
    key: createHash('sha256').update(drawn).digest('base64'),
  }
}
