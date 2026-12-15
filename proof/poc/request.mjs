/** Bound the JSON request before parsing Markdown or running ELK. */
import { SourceError } from './contract.mjs'
import { compile } from './compile.mjs'
import { layout } from './layout.mjs'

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

/**
 * Bind independent layouts to the two views of a single source revision.
 * @throws {SourceError} For an invalid request, source or layout.
 */
export async function renderRequest(request) {
  const { source, width } = (await readSubmission(request)) ?? {}
  if (!Number.isInteger(width) || width < 288 || width > 1120)
    throw new SourceError(
      'The preview width is outside the supported range.',
      'Choose a width from 288 to 1120 px.',
    )
  if (typeof source !== 'string' || Buffer.byteLength(source) > 96 * 1024)
    throw new SourceError('Expected Markdown up to 96 KiB.', 'Paste one graph or two adjacent views.')
  const locations = new Map()
  const document = compile(source, locations)
  for (const view of [document.root, document.child]) {
    if (!view) continue
    try {
      view.geometry = await layout(view, width)
    } catch (cause) {
      if (!(cause instanceof SourceError)) throw cause
      const {header, links} = locations.get(view)
      const {line, column} = links.get(cause.link) ?? header
      throw new SourceError(cause.message, cause.diagnostic.repair, line, column, {cause})
    }
  }
  return document
}
