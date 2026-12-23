/** Charts drawn by Mermaid 13.0.0, placed as a picture inside a Relay figure. Disposable. */
import { readFile } from 'node:fs/promises'
import { dark, light, text } from '../../../dist/render/ink.js'
import { board, figure } from './page.mjs'

const css = `
.numbers { border-collapse: separate; border-spacing: 0 2px; margin: 12px 0 0; font-size: 15px; line-height: 24px }
.numbers th, .numbers td { text-align: right; padding: 4px 12px; font-weight: 400; background: #f8faf9; font-variant-numeric: tabular-nums }
.numbers tr > :first-child { text-align: left; padding-right: 40px } .numbers thead th { font-weight: 650; background: none }
.dark .numbers td, .dark .numbers tbody th { background: #202e29 }
`
/** Mermaid's drawing as an image in Relay's own svg, at the width it reads best. */
async function picture(name, width, column, label, legend = '') {
  const drawn = await readFile(new URL(`../charts/${name}.svg`, import.meta.url), 'utf8')
  const [, x, y, w, h] = drawn.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).map(Number)
  const height = Math.round((h * width) / w)
  // An image needs a size of its own. Mermaid writes only a width of 100%.
  const sized = drawn.replace('width="100%"', `width="${w}" height="${h}"`)
  const tall = height + (legend && 44)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${column}" height="${tall}" viewBox="0 0 ${column} ${tall}" role="img" aria-label="${label}"><image width="${width}" height="${height}" href="data:image/svg+xml;base64,${Buffer.from(sized).toString('base64')}"/>${legend && `<g transform="translate(14 ${height + 14})">${legend}</g>`}</svg>`
}
/** Relay's own legend, for a chart with more than one series. */
const series = (fill, p) =>
  `<rect width="30" height="20" fill="${fill}" stroke="${p.stroke}" stroke-width="1.25"/>${text('Orders a day', 40, 15, p.heading)}` +
  `<g transform="translate(146 0)"><path d="M0 10H30" stroke="${p.stroke}" stroke-width="2"/>${text('Goal', 40, 15, p.heading)}</g>`
const table = (heads, rows) => `<table class="numbers"><thead><tr>${heads.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([name, ...rest]) => `<tr><th>${name}</th>${rest.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
const named = (html, body = '') => html.replace('<details class="relay-walkthrough"><summary>Read the walkthrough</summary>', `<details class="relay-walkthrough" ${body && 'open'}><summary>See the numbers</summary>${body}`)

const charts = {
  pie: { title: 'Why customers call', path: ['Shop', 'Support'], wide: 620, phone: 328, numbers: table(['Reason', 'Calls', 'Share'], [['Late parcel', 42, '42%'], ['Wrong size', 27, '27%'], ['Card declined', 19, '19%'], ['Something else', 12, '12%']]) },
  xy: { title: 'Orders a day', path: ['Shop', 'Orders a day'], wide: 720, phone: 328, numbers: table(['Month', 'Orders a day', 'Goal'], [['Jan', 180, 200], ['Feb', 210, 240], ['Mar', 260, 280], ['Apr', 250, 320], ['May', 340, 360], ['Jun', 430, 400]]) },
}
async function page(name, theme) {
  const c = charts[name]
  const legend = name === 'xy' ? series(theme === 'dark' ? '#4d59b8' : light.gateway, theme === 'dark' ? dark : light) : ''
  return board(c.title, [
    { size: 'middle', note: 'What the part opens to, 720 px column, with the numbers open', html: named(figure({ theme, path: c.path, title: name === 'pie' ? c.title : undefined, map: await picture(`${name}-wide-${theme}`, c.wide, 720, c.title, legend) }), c.numbers) },
    { size: 'phone', note: 'Phone, 328 px column', html: named(figure({ theme, path: c.path, title: name === 'pie' ? c.title : undefined, map: await picture(`${name}-phone-${theme}`, c.phone, 328, c.title, legend) })) },
  ], theme).replace('</style>', css + '</style>')
}
export const pie = await page('pie', 'light')
export const pieDark = await page('pie', 'dark')
export const xy = await page('xy', 'light')
export const xyDark = await page('xy', 'dark')
