/** Separates plain placeholders from HTML in Mermaid labels, before decoding entities. */
const formatting = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins', 'mark', 'small', 'big', 'sub', 'sup',
  'code', 'kbd', 'samp', 'var', 'tt', 'span', 'font', 'center',
])

/** HTML elements that do more than format text, including obsolete elements and foreign roots. */
const elements = new Set(`
  a abbr acronym address applet area article aside audio base basefont bdi bdo bgsound blockquote body
  br button canvas caption cite col colgroup command content data datalist dd details dfn dialog dir div
  dl dt embed fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html
  iframe image img input isindex keygen label legend li link main map marquee math menu menuitem meta meter
  nav nobr noembed noframes noscript object ol optgroup option output p param picture plaintext portal pre
  progress q rb rp rt rtc ruby script search section select selectedcontent shadow slot source strike style
  summary svg table tbody td template textarea tfoot th thead time title tr track ul video wbr xmp
`.trim().split(/\s+/))

/** Match a whole tag, including any greater-than signs inside quoted attributes, on one line. */
const tag = /<\/?([a-z][a-z0-9]*)(?:[ \t](?:[^<>"'\r\n]|"[^"\r\n]*"|'[^'\r\n]*')*)?\/?>/iy

/** Drops formatting, keeps non-HTML words such as <JWT>, and refuses other markup. */
export function withoutFormatting(text: string): string | undefined {
  let plain = ''
  let start = 0
  for (const { index } of text.matchAll(/<[a-z/!?]/gi)) {
    if (index < start) continue
    tag.lastIndex = index
    const match = tag.exec(text)
    if (!match) return
    const name = match[1].toLowerCase()
    plain += text.slice(start, index)
    if (!formatting.has(name)) {
      if (elements.has(name) || match[0] !== '<' + match[1] + '>') return
      plain += match[0]
    }
    start = tag.lastIndex
  }
  return plain + text.slice(start)
}
