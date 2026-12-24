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
// An auto drawing is printed in light. In the dark, each shape takes its token's color from the page.
const automatic = Object.keys(light).flatMap((token) =>
  ['fill', 'stroke'].map(
    (property) =>
      `  :is(.relay-figure,.relay-camera)[data-theme=auto] svg [data-${property}=${token}] {${property}: var(${variable(token)})}`,
  ),
)
const own = (theme) => ['fill', 'stroke'].map(property =>
  `  :is(.relay-figure,.relay-camera)[data-theme=${theme}] svg [data-${property}=own][style] {${property}: var(--own-dark)}`,
).join('\n') +
  // An element whose fill and stroke both have a pair keeps the stroke's under another name.
  `\n  :is(.relay-figure,.relay-camera)[data-theme=${theme}] svg [data-stroke=own][style*="--own-line-dark"] {stroke: var(--own-line-dark)}`
/** Gives every token its variable. A palette only sets the ones for each mode. */
const variables = (mode, colors) =>
  Object.entries(colors)
    .map(([token, color]) => '  ' + variable(token) + ': var(' + modeVariable(mode, token) + ', ' + color + ');')
    .join('\n')
const themed = (theme) =>
  `:is(.relay-figure, .relay-article)[data-theme=${theme}], [data-relay-root]:has(.relay-figure[data-theme=${theme}]), .relay-article:has(.relay-figure[data-theme=${theme}])`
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
    '\n' + own('dark') + '\n@media (prefers-color-scheme: dark) {\n' + own('auto') + '\n' +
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
const interactive = ['player/player.css', 'player/controls.css', 'explorer/explorer.css', 'player/gantt.css', 'player/gantt-tags.css']
await writeFile(
  'dist/player/interactive.css',
  (await Promise.all(interactive.map((path) => readFile('src/' + path, 'utf8')))).join('\n'),
)

await writeFile('dist/reader/reader.css', await readFile('src/reader/reader.css'))
