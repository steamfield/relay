/** Bound the JSON request before parsing Markdown or running ELK. */
import { SourceError } from './contract.mjs'
import { compileDocument } from './source/document.mjs'

async function readSubmission(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new SourceError('Expected a JSON request.', 'Render from the Relay page.')
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 256 * 1024) throw new SourceError('Request exceeds 256 KiB.', 'Paste a smaller example.')
    chunks.push(chunk)
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)))
  } catch (cause) {
    throw new SourceError('Unreadable JSON request.', 'Send valid UTF-8 JSON.', 1, 1, { cause })
  }
}

/** Compile local Markdown, leaving the layout worker independent of the server.
 * @throws {SourceError} On invalid input or an exceeded document limit.
 */
export async function renderRequest(request) {
  const { source } = (await readSubmission(request)) ?? {}
  if (typeof source !== 'string' || Buffer.byteLength(source) > 96 * 1024)
    throw new SourceError('Expected Markdown up to 96 KiB.', 'Paste a smaller document.')
  const document = compileDocument(source)
  if (!document.roots.length && !document.diagnostics.length)
    throw new SourceError('No diagram found.', 'Paste a mermaid fence containing a flowchart.')
  return document
}
