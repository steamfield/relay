/** Compares each theme's font with the widths Relay reserves for system fonts: `node mocks/033/fonts.mjs`. */
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { themes } from './themes.mjs'

const here = import.meta.dirname
const reserved = JSON.parse(readFileSync(join(here, '../../src/layout/advances.json'), 'utf8'))
/** Every label, message, field and caption in the diagrams of our docs, examples and site. */
const files = execFileSync('git', ['ls-files', '*.md'], { cwd: join(here, '../..'), encoding: 'utf8' }).trim().split('\n')
  .filter((file) => /^(docs|Examples|README|Language|apps\/landing\/src\/diagrams)/.test(file))
const fences = files.flatMap((file) => [...readFileSync(join(here, '../..', file), 'utf8').matchAll(/```mermaid\n([\s\S]*?)```/g)].map((m) => m[1]))
const words = [...new Set(fences.flatMap((fence) =>
  [...fence.matchAll(/"([^"\n]+)"|[[({|]([^\][(){}|"\n]+)[\])}|]|: ?([^\n]+)$|^ +(?:\w+ )?(\w+) *$/gm)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4]).trim())))].filter((text) => /[\p{L}\d]/u.test(text))

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent('<body></body>')
for (const theme of themes.filter((t) => t.file)) {
  const data = readFileSync(join(here, `fonts/${theme.file}.woff2`)).toString('base64')
  await page.addStyleTag({ content: `@font-face{font-family:"${theme.font}";font-weight:400 700;size-adjust:${theme.adjust ?? 100}%;src:url(data:font/woff2;base64,${data})}` })
  for (const [weight, drawn] of [[400, 400], [600, 650]]) {
    const widths = await page.evaluate(async ({ font, drawn, words }) => {
      await document.fonts.load(`${drawn} 100px "${font}"`)
      const context = document.createElement('canvas').getContext('2d')
      context.fontKerning = 'none'
      context.font = `${drawn} 1000px "${font}"`
      const letters = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
      return { letters: letters.map((c) => [c, context.measureText(c).width]), words: words.map((w) => context.measureText(w).width) }
    }, { font: theme.font, drawn, words })
    const over = widths.letters.filter(([c, w]) => w > reserved[weight][c.charCodeAt(0)] + 1)
    const room = words.map((w) => [...w].reduce((sum, c) => sum + (reserved[weight][c.codePointAt(0)] ?? 1000), 0))
    const ratios = widths.words.map((w, i) => w / room[i]).sort((a, b) => b - a)
    const worst = words.map((w, i) => [w, widths.words[i] / room[i]]).sort((a, b) => b[1] - a[1])[0]
    const most = Math.max(...over.map(([c, w]) => w / reserved[weight][c.charCodeAt(0)]), 1)
    console.log(`${theme.font} ${drawn}${theme.adjust ? ` at ${theme.adjust}%` : ''}: ${over.length} of 95 letters are wider (${over.map(([c]) => c).join('')}). At most ${((most - 1) * 100).toFixed(0)}% wider. ${words.length} texts: ` +
      `${ratios.filter((r) => r > 1).length} wider, median ${(ratios[ratios.length >> 1] * 100).toFixed(0)}%, widest ${(worst[1] * 100).toFixed(0)}% "${worst[0]}"`)
  }
}
await browser.close()
