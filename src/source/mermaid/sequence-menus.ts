/** Reads the links a sequence gives its participants, which the text version lists. */
import type { SequenceMenuStmt } from '@mermaid-js/diagram-sequence/language'
import { isSafeAddress } from '../../address.js'
import { oneLine } from '../../contract.js'
import { fail } from '../syntax.mjs'
import { readLines } from './labels.js'
import type { Range } from './parse.js'
import type { Reading } from './sequence.js'
import { keywordRange } from './sequence-blocks.js'
import { textRange, warn, warnCutText } from './sequence-text.js'

/** As much as a published sequence can hold. */
const limits = { links: 60, name: 80, address: 2048 }

/** Reads one entry of a menu, or returns nothing when it has no name or an address Relay doesn't list. */
function readMenuLink({ locate }: Reading, label: string, href: unknown, range: Range) {
  if (typeof href !== 'string' || !isSafeAddress(href)) return
  // Mermaid has already turned #35; into &#35; in both.
  const decode = (text: string, limit: number) =>
    readLines({ text, markdown: false, range }, limit, locate).text
  const link = { label: oneLine(decode(label, limits.name)), href: decode(href, limits.address) }
  if (link.label && isSafeAddress(link.href)) return link
}

/** Reads `link` and `links` for the text version. `properties` and `details` have no place in it. */
export function readMenu(reading: Reading, statement: SequenceMenuStmt) {
  const { source, locate, notices, graph } = reading
  const { type, participant: part, range, text, links = {} } = statement
  if (type === 'Properties' || type === 'Details') {
    const keyword = locate(keywordRange(reading, range))
    const message = 'Relay ignores ' + type.toLowerCase() + '.'
    warn(notices, type, keyword, message, 'Remove it, or keep it for Mermaid.')
    return
  }
  warnCutText(source, range, notices, locate)
  const written = text ? textRange(source, range) : range
  // Mermaid makes a name out of the address when `link` has no name before an @.
  const nameless = type === 'Link' && text.indexOf('@') < 1
  for (const [label, href] of Object.entries(links)) {
    const link = nameless ? undefined : readMenuLink(reading, label, href, written)
    if (!link) {
      warn(
        notices, 'link', locate(written),
        'Relay leaves out a link without a name or a safe address.',
        'Write a name, and an http, https, mailto or relative address.',
      )
      continue
    }
    const listed = (graph.sequence.links ??= [])
    if (listed.length === limits.links)
      fail(
        'E_LIMIT',
        locate(written),
        'A sequence can have up to ' + limits.links + ' links in menus.',
        'Remove some of them.',
      )
    listed.push({ part, ...link })
  }
}
