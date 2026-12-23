/**
 * Author colors among Relay's own. Relay compiles, lays out and draws the diagram. The mock only swaps the
 * colors of the parts an author marked, and adds the author's words to the legend.
 */
import { dark, light, text } from '../../../dist/render/ink.js'
import { offset } from '../../../dist/render/parts.js'
import { renderSvg } from '../../../dist/render/index.js'
import { compile } from '../../../dist/core/index.js'
import { board, controls, figure } from './page.mjs'

const graph = `flowchart LR
  shop[Shop] --> api[API]
  api --> orders[Orders]
  api --> gifts[(Gift cards)]
  orders --> pay[Payments]
  orders --> db[(Order history)]
  orders -.-> mail[Email]
`
const story = `
  %%@step ask "Orders asks Payments to charge the card"
  %%@send orders -> pay "Charge $42"
  %%@state orders waiting "For Payments"
`
const kinds = '\n  %%@relay 1\n  %%@view shop "Shop"\n  %%@kind api gateway\n  %%@kind mail worker\n'
export const marked = {
  pay: { fill: '#f4a6a0', says: 'down right now', room: 98 },
  gifts: { fill: '#c9e08f', says: 'new this month', room: 98 },
}

function must(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics ?? result, null, 1))
  return result.value
}

const shine = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => (Math.max(shine(a), shine(b)) + 0.05) / (Math.min(shine(a), shine(b)) + 0.05)

/** Print each marked part in its author's color, the way a job color is printed. */
function recolor(svg, p, playing) {
  for (const [id, { fill }] of Object.entries(marked)) {
    const at = svg.indexOf(`<g data-node="${id}"`)
    const end = svg.indexOf('</g></g>', at)
    let part = svg.slice(at, end)
    if (part.includes('class="slab"')) part = part.replace(/(class="slab"[^>]*fill=")[^"]+/, `$1${fill}`)
    else
      part = part.replace(/<rect class="face" fill="([^"]+)" (stroke="[^"]+" stroke-width="[^"]+") +([^>]*)\/>/, (_, face, line, box) => offset('rect', box, 6, fill, face, line, playing))
    // A plain part's name sits on the color, so it takes whichever ink can be read there.
    if (!playing && contrast(p.ink, fill) < 4.5) part = part.replace(/<text [^>]*>/g, (tag) => tag.replace(/fill="[^"]+"/, `fill="${light.ink}"`))
    svg = svg.slice(0, at) + part + svg.slice(end)
  }
  const last = [...svg.slice(svg.indexOf('data-legend')).matchAll(/<g transform="translate\(([\d.]+) ([\d.]+)\)">/g)]
  const [, , y] = last.at(-1)
  const width = +svg.match(/ width="([\d.]+)"/)[1]
  let extra = '', x = +last[0][1], row = +y + 32
  for (const { fill, says, room } of Object.values(marked)) {
    if (x + 40 + room > width - 10) (x = +last[0][1]), (row += 32)
    extra += `<g transform="translate(${x} ${row})">${offset('rect', 'width="30" height="20" rx="3"', 4, fill, p.face, `stroke="${p.stroke}" stroke-width="1.25"`, playing)}${text(says, 40, 15, p.heading)}</g>`
    x += 60 + room
  }
  const height = +svg.match(/ height="([\d.]+)"/)[1], tall = row + 38
  return svg.replace('</svg>', extra + '</svg>').replace(` height="${height}"`, ` height="${tall}"`).replace(/viewBox="([\d.-]+) 0 ([\d.]+) [\d.]+"/, `viewBox="$1 0 $2 ${tall}"`).replace(`height="${height}" fill="${p.paper}"`, `height="${tall}" fill="${p.paper}"`)
}

export async function drawn(theme, playing, layout = 'wide') {
  const view = must(await compile(graph + kinds + (playing ? story : '')))
  const p = theme === 'dark' ? dark : light
  return recolor(must(renderSvg(view, { theme, layout, ...(playing && { step: 'ask' }) })), p, playing)
}
export const told = {
  position: 'Step 1 of 1', time: '3.20 / 3.20 s', caption: 'Orders asks Payments to charge the card',
  messages: [['Orders → Payments · Charge $42', 'Arrived · Orders waiting']],
  ended: true,
  steps: [{ name: 'Ask', progress: 1, current: true }],
}

export const sample = board('Author colors among Relay’s own', [
  { size: 'colors', note: 'A plain diagram, light', html: figure({ map: await drawn('light', false) }) },
  { size: 'colors', note: 'One step of a story, light', html: figure({ map: await drawn('light', true), controls: controls(told) }) },
])
export const inDark = board('Author colors among Relay’s own, dark', [
  { size: 'colors', note: 'A plain diagram, dark', html: figure({ theme: 'dark', map: await drawn('dark', false) }) },
  { size: 'colors', note: 'One step of a story, dark', html: figure({ theme: 'dark', map: await drawn('dark', true), controls: controls(told) }) },
], 'dark')
