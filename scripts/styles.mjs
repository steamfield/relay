/** Concrete SVG attributes survive host filtering. Auto figures can also follow the page. */
import { light, dark } from '../dist/render/ink.js'
import { modeVariable, variable } from '../dist/color/variables.js'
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
// The plates have one value in both modes, and their colors are never swapped by value.
const plates = Object.keys(light).slice(Object.keys(light).indexOf('plate'))
for (const [name, color] of Object.entries(light)) {
  if (name === 'face' || plates.includes(name)) continue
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
/** Gives every token its variable. A palette only sets the ones for each mode. */
const variables = (mode, colors) =>
  Object.entries(colors)
    .map(([token, color]) => '  ' + variable(token) + ': var(' + modeVariable(mode, token) + ', ' + color + ');')
    .join('\n')
const themed = (theme) =>
  `.relay-figure[data-theme=${theme}], [data-relay-root]:has(.relay-figure[data-theme=${theme}]), .relay-article:has(.relay-figure[data-theme=${theme}])`
const palette =
  `.relay-figure, [data-relay-root], .relay-article {\n${variables('light', light)}\n}\n` +
  `${themed('dark')} {\n${variables('dark', dark)}\n}\n` +
  `@media (prefers-color-scheme: dark) {\n${themed('auto')} {\n${variables('dark', dark)}\n}\n}\n`

await writeFile(
  'dist/render/figure.css',
  palette +
    widths.join('\n') +
    '\n' +
    base +
    '\n@media (prefers-color-scheme: dark) {\n' +
    automatic.join('\n') +
    '\n}\n',
)

// The same colors for a site that uses Tailwind 4: `bg-relay-store`, `text-relay-later-line`.
await writeFile(
  'dist/render/theme.css',
  '@theme {\n' +
    Object.entries(light)
      .map(([token, color]) => `  --color-${variable(token).slice(2)}: light-dark(${color}, ${dark[token]});`)
      .join('\n') +
    '\n}\n',
)

// Keep the static stylesheet independently usable on sites that opt out of enhancement.
const interactive = ['player/player.css', 'player/controls.css', 'explorer/explorer.css']
await writeFile(
  'dist/player/interactive.css',
  (await Promise.all(interactive.map((path) => readFile('src/' + path, 'utf8')))).join('\n'),
)

await writeFile('dist/reader/reader.css', await readFile('src/reader/reader.css'))
