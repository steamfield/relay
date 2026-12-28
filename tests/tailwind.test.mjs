/** The colors have one definition. The theme, the stylesheet and the design document all repeat it. */
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { dark, light } from './palettes.mjs'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const kebab = (token) => token.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase())

test('the Tailwind theme has every color for both modes, and nothing else', () => {
  const theme = readFileSync(new URL(import.meta.resolve('@steamfield/relay/tailwind.css')), 'utf8')
  const found = [...theme.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, color]) => [name, color])
  assert.match(theme, /^@theme \{/)
  assert.deepEqual(
    found,
    Object.keys(light).map((token) => ['color-relay-' + kebab(token), `light-dark(${light[token]}, ${dark[token]})`]),
  )
})

test('DESIGN.md lists every color as it is', () => {
  const table = read('DESIGN.md').split('## Starting tokens')[1].split('### Type and spacing')[0]
  const listed = {}
  for (const row of table.matchAll(/^\| ([\w /]+) \| (`#.*?) \| (.*?) \|/gm)) {
    const names = row[1].split(' / ')
    const inLight = row[2].match(/#\w{6}/g).map((color) => color.toLowerCase())
    const inDark = row[3] === 'the same' ? inLight : row[3].match(/#\w{6}/g).map((color) => color.toLowerCase())
    for (const [i, name] of names.entries()) listed[name] = [inLight[i], inDark[i]]
  }
  // Colors for authors to use, which no drawing uses by itself.
  delete listed.markRed
  delete listed.markGreen
  assert.deepEqual(listed, Object.fromEntries(Object.keys(light).map((token) => [token, [light[token], dark[token]]])))
})

test('the figure stylesheet has no color of its own', () => {
  assert.deepEqual(read('src/render/figure.css').match(/#[0-9a-f]{3,8}\b/gi), null)
})

test('the web app types none of Relay’s colors', () => {
  const colors = new Set([...Object.values(light), ...Object.values(dark)])
  const files = globSync('apps/web/**/*.{css,html,mjs,ts}', { cwd: new URL('..', import.meta.url) })
  assert.ok(files.includes('apps/web/app.css'))
  const typed = files.flatMap((file) => read(file).match(/#[0-9a-f]{6}\b/gi)?.filter((c) => colors.has(c.toLowerCase())).map((c) => file + ' ' + c) ?? [])
  assert.deepEqual(typed, [])
})
