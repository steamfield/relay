import MarkdownIt from 'markdown-it'
import { paletteStyle } from '../color/variables.js'

// Keep HTML parsing enabled so an example inside an opaque HTML block stays literal.
// Replace every renderer that can output author HTML, fetch bytes or follow a local path.
const md = new MarkdownIt({ html: true })
const escape = md.utils.escapeHtml
const rules = md.renderer.rules
rules.html_inline = rules.html_block = (tokens, i) => escape(tokens[i].content)
rules.image = (tokens, i) => escape(tokens[i].content)
const safeLink = (href) => /^https?:\/\//i.test(href) || /^#[A-Za-z][\w-]*$/.test(href)
rules.link_open = (tokens, i, options, env) => {
  const href = tokens[i].attrGet('href')
  env.link = safeLink(href)
  return env.link
    ? '<a href="' + escape(href) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'
    : '<span>'
}
rules.link_close = (_t, _i, _o, env) => (env.link ? '</a>' : '</span>')
const literal = rules.fence
rules.fence = (tokens, i, options, env, renderer) =>
  env.fences.get(tokens[i].map[0] + 1) ?? literal(tokens, i, options, env, renderer)

/** Writes the article around the drawings. Its links and notices take the same colors as the drawings. */
export function prose(doc, roots, diagnostics, settings, pending = false) {
  const { theme = 'auto', palette } = settings
  const fences = new Map()
  for (const [index, root] of roots.entries()) {
    for (const [j, view] of root.views.entries()) {
      if (fences.has(view.fence.line)) continue
      fences.set(
        view.fence.line,
        j
          ? ''
          : pending
            ? '<div role="status" class="relay-pending" data-relay-pending="' + index + '">Preparing diagram…</div>'
            : '<div data-relay-block="' + index + '">' + root.html + '</div>',
      )
    }
  }
  for (const [index, block] of doc.blocks.entries()) {
    const drawing = fences.get(block.range.line)
    const errors = diagnostics.filter(
      (d) => d.block === index + 1 && (drawing === undefined || d.severity === 'error'),
    )
    if (!errors.length) continue
    const source = escape(doc.markdown.slice(block.range.start, block.range.end))
    const notes = errors
      .map(
        (d) =>
          '<p><strong>Line ' +
          (d.range?.line ?? block.range.line) +
          '</strong> · ' +
          escape(d.message) +
          ' ' +
          escape(d.repair) +
          '</p>',
      )
      .join('')
    fences.set(
      block.range.line,
      (drawing ?? '') +
        '<aside class="relay-notice" data-relay-error="' +
        index +
        '">' +
        notes +
        '<pre><code>' +
        source +
        '</code></pre></aside>',
    )
  }
  const style = palette ? ' style="' + paletteStyle(palette) + '"' : ''
  return '<article class="relay-article" data-theme="' + theme + '"' + style + '>' + md.render(doc.markdown.replace(/^\uFEFF/, ''), { fences }) + '</article>'
}
