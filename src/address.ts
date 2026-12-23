/** Decides which web addresses from a diagram's source, or from a published page, may become links. */

const named: Record<string, string> = { colon: ':', tab: '\t', newline: '\n', sol: '/', bsol: '\\', amp: '&' }

/** Turns character references that could spell out a scheme or a host into their characters. */
function decoded(text: string) {
  return text.replace(/&(?:#x([\da-f]+);?|#(\d+);?|([a-z]+);)/gi, (written, hex, decimal, name) => {
    if (name) return Object.hasOwn(named, name.toLowerCase()) ? named[name.toLowerCase()] : written
    const code = hex ? parseInt(hex, 16) : Number(decimal)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ''
  })
}

/** Where a relative address is tried out. A page of the reader's own could be anywhere. */
const here = 'https://relay.invalid/page/'

function leadsSomewhereSafe(text: string) {
  if (!text || /[\s\p{Cc}]/u.test(text) || /^[\\/]{2}/.test(text)) return false
  // A base URL would supply its own host for an incomplete address such as https:.
  if (/^[a-z][a-z\d+.-]*:/i.test(text))
    return URL.canParse(text) && ['http:', 'https:', 'mailto:'].includes(new URL(text).protocol)
  return URL.canParse(text, here) && new URL(text, here).host === 'relay.invalid'
}

/**
 * Tells whether an address is http, https, mailto or relative to the page. An address that starts with two
 * slashes isn't relative, because it names another host. Character references are read both ways, so one can't
 * hide a scheme from this check and show it to a page that decodes it.
 */
export function isSafeAddress(text: string): boolean {
  return leadsSomewhereSafe(text) && leadsSomewhereSafe(decoded(text))
}
