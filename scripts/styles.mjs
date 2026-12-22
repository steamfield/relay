/** Concrete SVG attributes survive host filtering. Auto figures can also follow the page. */
import { light, dark } from '../dist/render/ink.js'
import { readFile, writeFile } from 'node:fs/promises'
const base = await readFile('src/render/figure.css', 'utf8')
const widths = []
for (let i = 1; i <= 17; i++) {
  const min = i * 64
  widths.push(`@container relay (min-width:${min}px) {
  .relay-map[data-fit="${min}"] [data-layout=compact] {display:none}
  .relay-map[data-fit="${min}"] [data-layout=wide] {display:block}
}`)
}
const automatic = []
for (const [name, color] of Object.entries(light)) {
  if (name === 'face') continue
  // A slab lies on the page behind its part, so it follows the page even under a fixed plate.
  automatic.push(
    `  :is(.relay-figure,.relay-camera)[data-theme=auto] svg .slab[fill="${color}"] { fill: ${dark[name]} }`,
  )
  for (const property of ['fill', 'stroke']) {
    const target = `[${property}="${color}"]:not([data-palette=fixed] *)`
    automatic.push(
      `  :is(.relay-figure,.relay-camera)[data-theme=auto] svg ${target} { ${property}: ${dark[name]} }`,
    )
  }
}
automatic.push(
  '  :is(.relay-figure,.relay-camera)[data-theme=auto] svg [data-palette=base] .face[fill="#ffffff"] {fill: ' +
    dark.face +
    '}',
  '  :is(.relay-figure,.relay-camera)[data-theme=auto] svg [data-palette=base] > g[stroke="#ffffff"] {stroke: ' +
    dark.face +
    '}',
)
await writeFile(
  'dist/render/figure.css',
  widths.join('\n') +
    '\n' +
    base +
    '\n@media (prefers-color-scheme: dark) {\n' +
    automatic.join('\n') +
    '\n}\n',
)

// Keep the static stylesheet independently usable on sites that opt out of enhancement.
const interactive = ['player/player.css', 'player/controls.css', 'explorer/explorer.css']
await writeFile(
  'dist/player/interactive.css',
  (await Promise.all(interactive.map((path) => readFile('src/' + path, 'utf8')))).join('\n'),
)

await writeFile('dist/reader/reader.css', await readFile('src/reader/reader.css'))
