/** Gives each drawing on the page with all views the font of its theme. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const fonts = { 'Relay Bitter': 'bitter.woff2', 'Relay Rubik': 'rubik.woff2' }

function face(family, file) {
  const data = readFileSync(join(__dirname, 'media', file)).toString('base64')
  return `<style>@font-face{font-family:"${family}";font-weight:400 700;src:url(data:font/woff2;base64,${data})}</style>`
}

/** Writes the font into every drawing that names it. A drawing here is an image, which can't use the page's fonts. */
export function withFonts(html) {
  for (const [family, file] of Object.entries(fonts)) {
    if (!html.includes(encodeURIComponent(family))) continue
    const style = encodeURIComponent(face(family, file))
    html = html.replace(/ src="data:image\/svg\+xml,%3Csvg.*?%3E/g, (opening) => opening + style)
  }
  return html
}
