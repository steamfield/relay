import { loadCompiler, scope } from '../playground/source.mjs'

/** Keep file errors independent of the compiler needed to check edits. */
export async function openDocument(input) {
  const file = await input
  if (file.error) return file
  const loaded = await loadCompiler()
  if (loaded.ok) return { ...file, compiler: loaded.value }
  const { message, repair, cause } = loaded.diagnostics[0]
  return { error: message + ' ' + repair, cause }
}

export const maxBytes = 2 * 1024 * 1024

export async function openFile(file) {
  if (!file || !Number.isSafeInteger(file.size) || file.size < 0 || typeof file.arrayBuffer !== 'function')
    return { error: 'Select one local Markdown file.' }
  if (file.size > maxBytes) return { error: 'This file exceeds 2 MiB. Choose a smaller document.' }
  if (!file.size) return { error: 'This file is empty. Choose a Markdown document with some text.' }
  let content
  try {
    content = await file.arrayBuffer()
  } catch (cause) {
    return { error: 'Could not read the selected file. Check access and try opening it again.', cause }
  }
  try {
    const markdown = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(content)
    if (!markdown.trim()) return { error: 'This file has no text. Choose another document.' }
    if (markdown.includes('\0'))
      return { error: 'This file contains binary data. Choose a UTF-8 Markdown file.' }
    return { markdown, name: file.name || 'Document.md' }
  } catch (cause) {
    return { error: 'The file is not UTF-8 text. Save it as UTF-8 and try again.', cause }
  }
}

/** Accept only changes within the requested body of the original revision. */
export function matchesEdit(session, request, proposed) {
  if (
    !session ||
    !request ||
    !proposed ||
    !Number.isSafeInteger(request.blockIndex) ||
    session.documentId !== request.documentId ||
    proposed.documentId !== request.documentId ||
    proposed.blockIndex !== request.blockIndex ||
    proposed.revision !== request.revision ||
    session.document.revision !== request.revision ||
    request.source !== session.document.markdown
  )
    return false
  const block = session.document.blocks[request.blockIndex]
  if (!block || block.range.start !== request.range?.start || block.range.end !== request.range?.end)
    return false
  const { compileDocument, editBlock } = session.compiler
  const parsed = compileDocument(proposed.markdown, { host: session.document.host })
  if (!parsed.ok) return false
  const replacement = parsed.value.blocks[request.blockIndex]
  if (!replacement?.closed) return false
  const target = scope(session.document, request.blockIndex, request.path)
  if (!target) return false
  if (target.path) {
    const prefix = block.body.slice(0, target.start)
    const suffix = block.body.slice(target.end)
    if (!replacement.body.startsWith(prefix) || !replacement.body.endsWith(suffix)) return false
  }
  const edited = editBlock(request.source, session.document, request.blockIndex, replacement.body)
  return edited.ok && proposed.markdown === edited.value
}

export function revisedName(filename) {
  return (
    filename.replace(/\.(?:md|markdown)$/i, '').replace(/[\\/\u0000-\u001f:*?"<>|]/g, '_') + '.revised.md'
  )
}
