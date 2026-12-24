/**
 * Makes the pictures at the top of README.md: the landing page's checkout, drawn by Mermaid and by Relay.
 * They are PNGs, because an SVG in an `<img>` can't bring its font and its text may not fit without it.
 * Run it by hand after the example or the drawing changes:
 * npm run build:cli && node scripts/readme-images.mjs
 */
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const project = resolve(import.meta.dirname, '..')
const examples = join(project, 'apps/landing/src/diagrams')
const output = join(project, '.github/images')
/** GitHub gives a README about 840 px on a laptop, so the drawings keep their real size there. */
const drawingWidth = 800
const margin = 20

/** Has the `relay` command draw the example, and returns its first drawing with the colors of its page. */
async function drawWithRelay(browser, theme, folder) {
  const target = join(folder, theme)
  const relay = join(project, 'dist/cli/relay.js')
  const look = ['--width', String(drawingWidth), '--theme', theme]
  execFileSync(process.execPath, [relay, 'sheet', join(examples, 'checkout.md'), '--out', target, ...look])
  const page = await browser.newPage()
  await page.goto(pathToFileURL(join(target, 'index.html')).href)
  const drawn = await page.evaluate(() => {
    const { backgroundColor: paper, color: ink } = getComputedStyle(document.body)
    return { image: document.querySelector('img').outerHTML, paper, ink }
  })
  await page.close()
  return drawn
}

/** Puts one drawing above the other, because side by side neither can be read in a README. */
function comparison(mermaid, { image, paper, ink }) {
  return `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; width: ${drawingWidth}px; padding: ${margin}px; background: ${paper}; color: ${ink} }
    h2 { margin: 0; font: 600 20px/1.3 system-ui, sans-serif }
    h2:not(:first-child) { margin-top: 24px }
    img, svg { display: block }
  </style><h2>Mermaid</h2>${mermaid}<h2>Relay</h2>${image}`
}

async function photograph(browser, html, path) {
  const viewport = { width: drawingWidth + 2 * margin, height: 100 }
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 })
  await page.setContent(html)
  await page.screenshot({ path, fullPage: true })
  await page.close()
}

const folder = await mkdtemp(join(tmpdir(), 'relay-readme-'))
const browser = await chromium.launch()
try {
  await mkdir(output, { recursive: true })
  for (const [theme, file] of [['light', 'checkout.mermaid.svg'], ['dark', 'checkout.mermaid.dark.svg']]) {
    const mermaid = await readFile(join(examples, file), 'utf8')
    const path = join(output, `mermaid-and-relay-${theme}.png`)
    await photograph(browser, comparison(mermaid, await drawWithRelay(browser, theme, folder)), path)
    console.log(path)
  }
} finally {
  await browser.close()
  await rm(folder, { recursive: true, force: true })
}
