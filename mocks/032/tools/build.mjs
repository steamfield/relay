/** node mocks/032/tools/build.mjs [name…]: writes each mock's page and its picture. Run npm run build first. */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

/** Each mock's page: the module it comes from and the export that holds it. */
const mocks = {
  'sequence-checkout': ['./checkout.mjs', 'sample'],
  'sequence-dark': ['./checkout.mjs', 'inDark'],
  'sequence-still': ['./checkout.mjs', 'still'],
  'sequence-together': ['./together.mjs', 'default'],
  'sequence-long': ['./long.mjs', 'default'],
  colors: ['./colors.mjs', 'sample'],
  'colors-dark': ['./colors.mjs', 'inDark'],
  flowchart: ['./flowchart.mjs', 'sample'],
  'flowchart-dark': ['./flowchart.mjs', 'inDark'],
  'flowchart-shapes': ['./flowchart.mjs', 'shapes'],
  'flowchart-groups': ['./flowchart.mjs', 'groups'],
  state: ['./states.mjs', 'sample'],
  'state-regions': ['./regions.mjs', 'sample'],
  'state-regions-dark': ['./regions.mjs', 'inDark'],
  er: ['./er.mjs', 'sample'],
  'er-dark': ['./er.mjs', 'inDark'],
  class: ['./classes.mjs', 'sample'],
  'class-dark': ['./classes.mjs', 'inDark'],
  mixed: ['./chain.mjs', 'sample'],
  'mixed-dark': ['./chain.mjs', 'inDark'],
  gantt: ['./plan.mjs', 'sample'],
  'gantt-dark': ['./plan.mjs', 'inDark'],
  'gantt-long': ['./plan.mjs', 'long'],
  'gantt-arrive': ['./arrive.mjs', 'sample'],
  'gantt-arrive-dark': ['./arrive.mjs', 'inDark'],
  'gantt-arrive-inside': ['./arrive.mjs', 'inside'],
  'gantt-arrive-story': ['./arrive.mjs', 'story'],
  'gantt-arrive-state': ['./arrive.mjs', 'state'],
  'chart-pie': ['./charts.mjs', 'pie'],
  'chart-pie-dark': ['./charts.mjs', 'pieDark'],
  'chart-xy': ['./charts.mjs', 'xy'],
  'chart-xy-dark': ['./charts.mjs', 'xyDark'],
}
const folder = fileURLToPath(new URL('../', import.meta.url))
const chosen = process.argv.slice(2)
await mkdir(folder + 'pictures', { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 } })
  for (const [name, [source, part]] of Object.entries(mocks)) {
    if (chosen.length && !chosen.includes(name)) continue
    await writeFile(`${folder}${name}.html`, (await import(source))[part])
    await page.goto('file://' + `${folder}${name}.html`)
    await page.locator('.board').screenshot({ path: `${folder}pictures/${name}.png` })
  }
} finally {
  await browser.close()
}
