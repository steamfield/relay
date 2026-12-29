/** Concrete SVG attributes survive host filtering. Auto figures can also follow the page. */
import { light, dark } from '../dist/color/ink.js'
import { modeVariable, variable } from '../dist/color/variables.js'
import { cp, readFile, writeFile } from 'node:fs/promises'

await cp('src/fonts', 'dist/fonts', { recursive: true })

const base = await readFile('src/render/figure.css', 'utf8')
const widths = []
for (let i = 1; i <= 17; i++) {
  const min = i * 64
  widths.push(`@container relay (min-width:${min}px) {
  .relay-map[data-fit="${min}"] [data-layout=compact] {display:none}
  .relay-map[data-fit="${min}"] [data-layout=wide] {display:block}
}`)
}
// An auto drawing is printed in light. In the dark, each shape takes its token's color from the page.
const automatic = Object.keys(light).flatMap((token) =>
  ['fill', 'stroke'].map(
    (property) =>
      `  :is(.relay-figure,.relay-camera)[data-mode=auto] svg [data-${property}=${token}] {${property}: var(${variable(token)})}`,
  ),
)
// An author's color is `own` and a theme's shade is `shade`. Both bring a color for each mode.
const paired = (mode) => ['own', 'shade'].flatMap((name) => [
  ...['fill', 'stroke'].map((property) =>
    `  :is(.relay-figure,.relay-camera)[data-mode=${mode}] svg [data-${property}=${name}][style] {${property}: var(--own-dark)}`),
  // An element whose fill and stroke both have a pair keeps the stroke's under another name.
  `  :is(.relay-figure,.relay-camera)[data-mode=${mode}] svg [data-stroke=${name}][style*="--own-line-dark"] {stroke: var(--own-line-dark)}`,
]).join('\n')
/** Gives every token its variable. A palette only sets the ones for each mode. */
const variables = (mode, colors) =>
  Object.entries(colors)
    .map(([token, color]) => '  ' + variable(token) + ': var(' + modeVariable(mode, token) + ', ' + color + ');')
    .join('\n')
const inMode = (mode) =>
  `:is(.relay-figure, .relay-article)[data-mode=${mode}], [data-relay-root]:has(.relay-figure[data-mode=${mode}]), .relay-article:has(.relay-figure[data-mode=${mode}])`
const palette =
  `.relay-figure, [data-relay-root], .relay-article {\n${variables('light', light)}\n}\n` +
  `${inMode('dark')} {\n${variables('dark', dark)}\n}\n` +
  `@media (prefers-color-scheme: dark) {\n${inMode('auto')} {\n${variables('dark', dark)}\n}\n}\n`

await writeFile(
  'dist/render/figure.css',
  palette +
    widths.join('\n') +
    '\n' +
    base +
    '\n' + paired('dark') + '\n@media (prefers-color-scheme: dark) {\n' + paired('auto') + '\n' +
    automatic.join('\n') +
    '\n}\n',
)

// The same colors for a site that uses Tailwind 4: `bg-relay-store`, `text-relay-later-line`.
await writeFile(
  'dist/render/tailwind.css',
  '@theme {\n' +
    Object.entries(light)
      .map(([token, color]) => `  --color-${variable(token).slice(2)}: light-dark(${color}, ${dark[token]});`)
      .join('\n') +
    '\n}\n',
)

// Keep the static stylesheet independently usable on sites that opt out of enhancement.
const interactive = ['player/player.css', 'player/controls.css', 'explorer/explorer.css', 'player/gantt.css', 'player/gantt-tags.css', 'player/trace.css']
await writeFile(
  'dist/player/interactive.css',
  (await Promise.all(interactive.map((path) => readFile('src/' + path, 'utf8')))).join('\n'),
)

await writeFile('dist/reader/reader.css', await readFile('src/reader/reader.css'))
