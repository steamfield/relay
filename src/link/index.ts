/**
 * Links that hold a document's diagrams. The Markdown is compressed into the part of the address after the
 * `#`, which a browser never sends to a server. Doesn't import the compiler, so a page can read a link cheaply.
 */
import { failure, success, type Result } from '../contract.js'
import type { Block, Document } from '../markdown/index.js'

/** Some chat apps cut an address longer than this. The number is a guess until someone tries more of them. */
export const LONG_LINK = 8000

/** Where a link opens. Without one it opens on the first diagram. */
export interface Destination {
  /** Which of the link's fences, from 1. Two of them can have a view with the same path. */
  fence?: number
  /** The path of a view. */
  view?: string
  /** The ID of a step, shown as it looks once it's finished. */
  step?: string
}

const PREFIX = 'playground/'
const VERSION = 'v1'
const maxBytes = 2 * 1024 * 1024
const blankLine = '\n\n'

function fenced(body: string): string {
  let longest = 2
  for (const [run] of body.matchAll(/`+/g)) longest = Math.max(longest, run.length)
  const fence = '`'.repeat(longest + 1)
  return fence + 'mermaid\n' + body.replace(/\r?\n$/, '') + '\n' + fence
}

// A fence that was never closed runs on into the author's own text.
const kept = ({ disposition, closed, lenient }: Block) =>
  disposition !== 'preserve' && closed && !(lenient && disposition === 'fallback')

/** Returns the place, from 1, that a fence of the document has in what `diagramsOf` gives. A left-out fence has none. */
export function fenceInLink({ blocks }: Document, index: number): number | undefined {
  const block = blocks[index]
  return block && kept(block) ? blocks.slice(0, index + 1).filter(kept).length : undefined
}

/**
 * Returns the diagrams of a document as Markdown, without the text around them. It's empty when none can be drawn.
 * An ordinary fence that Relay couldn't draw in `warn` mode is left out.
 * Diagrams that the text kept apart stay apart, because two fences with nothing between them can join up.
 */
export function diagramsOf({ blocks }: Document): string {
  if (!blocks.some(({ disposition }) => disposition === 'selected')) return ''
  let markdown = ''
  for (const [index, block] of blocks.entries()) {
    if (!kept(block)) continue
    const joined = block.adjacent && index > 0 && kept(blocks[index - 1])
    if (markdown) markdown += joined ? blankLine : blankLine + '---' + blankLine
    markdown += fenced(block.body)
  }
  return markdown && markdown + '\n'
}

const damaged = (cause?: unknown) =>
  failure('E_INPUT', 'This link is damaged or incomplete.', 'Ask for it again.', { cause })
const tooLarge = () =>
  failure('E_LIMIT', 'This link holds more than Relay can open.', 'Ask for the Markdown file instead.')

/** Reads a stream to its end, or returns nothing once it has given more than `limit` bytes. */
async function collect(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array | undefined> {
  const chunks: Uint8Array[] = []
  let length = 0
  // Not every browser can loop over a stream.
  const reader = stream.getReader()
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    length += next.value.length
    if (length > limit) {
      // The rest is never expanded.
      await reader.cancel()
      return undefined
    }
    chunks.push(next.value)
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

const through = (bytes: Uint8Array<ArrayBuffer>, transform: CompressionStream | DecompressionStream) =>
  new Blob([bytes]).stream().pipeThrough(transform) as ReadableStream<Uint8Array>

function toBase64Url(bytes: Uint8Array): string {
  const characters = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')
  return btoa(characters).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0))

/** Writes a destination as the query of a link, with only what it names. */
function queryOf({ fence, view, step }: Destination): string {
  const query = new URLSearchParams()
  if (fence !== undefined) query.set('fence', String(fence))
  if (view) query.set('view', view)
  if (step) query.set('step', step)
  return query.size ? '?' + query : ''
}

/**
 * Returns the part of a Playground address after the `#` that holds this Markdown.
 *
 * @param destination - Where the link opens. It isn't checked against the Markdown.
 */
export async function encodeLink(markdown: string, destination: Destination = {}): Promise<Result<string>> {
  if (typeof markdown !== 'string' || !markdown.trim() || !markdown.isWellFormed())
    return failure('E_INPUT', 'Expected Markdown to put in a link.', 'Pass the text that diagramsOf returns.')
  const bytes = new TextEncoder().encode(markdown)
  if (bytes.length > maxBytes)
    return failure('E_LIMIT', 'Document exceeds 2 MiB.', 'Divide the document into smaller articles.')
  const compressed = await collect(through(bytes, new CompressionStream('deflate-raw')), Infinity)
  return success(PREFIX + VERSION + '/' + toBase64Url(compressed!) + queryOf(destination))
}

const withoutHash = (fragment: string) => fragment.replace(/^#/, '')

/** Tells whether the part of an address after the `#` is meant to hold diagrams, even if it's damaged. */
export function isLink(fragment: string): boolean {
  const text = withoutHash(fragment)
  return text.startsWith(PREFIX) && text.length > PREFIX.length
}

/** Returns where a link opens, with only the parts it names. A part that can't be read is left out. */
export function destinationOf(fragment: string): Destination {
  const [, query = ''] = /\?(.*)$/s.exec(withoutHash(fragment)) ?? []
  const read = new URLSearchParams(query)
  const fence = /^[1-9]\d{0,4}$/.exec(read.get('fence') ?? '')?.[0]
  const view = read.get('view')
  const step = read.get('step')
  return { ...(fence && { fence: Number(fence) }), ...(view && { view }), ...(step && { step }) }
}

/** Returns the Markdown a link holds. Fails when the link is damaged, too large or from another version. */
export async function decodeLink(fragment: string): Promise<Result<string>> {
  const [, version, data] = /^playground\/(v\d+)\/([\w-]+)(?:\?.*)?$/s.exec(withoutHash(String(fragment))) ?? []
  if (!version) return damaged()
  if (version !== VERSION)
    return failure('E_UNSUPPORTED', 'This link needs a newer Relay.', 'Open it in the newest Playground.')
  try {
    const bytes = await collect(through(fromBase64Url(data), new DecompressionStream('deflate-raw')), maxBytes)
    if (!bytes) return tooLarge()
    return success(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  } catch (cause) {
    return damaged(cause)
  }
}
