/** What the page's scripts do for a figure that never plays: its own behavior, and a drawing in sections. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'

const flowchart = (source, path) => '```mermaid\nflowchart LR\n' + source + '\n%%@relay 1\n%%@view ' + path + '\n```\n'
const css = ['figure', 'interactive']
  .map((id) => readFileSync(new URL(import.meta.resolve('@steamfield/relay/' + id + '.css')), 'utf8'))
  .join('\n')

let browser, code, html
before(async () => {
  browser = await chromium.launch()
  const bundle = await build({
    stdin: {
      contents: `export { mount } from './dist/player/public.js'
        export { mountExplorer } from './dist/explorer/index.js'
        export { loadPlayers, registerStill, sessions, stills } from './dist/player/playable.js'`,
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'relay',
  })
  code = bundle.outputFiles[0].text
  const source = flowchart('a[Website] --> b[Payments]', 'shop "Shop"') + '\n' + flowchart('x --> y', 'shop.b')
  html = value(await prepareDocument(source, { strict: true })).roots[0].html
})
after(() => browser?.close())

/** Opens the two connected flowcharts, before anything is mounted. */
async function openPage(t, options = {}) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce', ...options })
  t.after(() => page.close())
  page.setDefaultTimeout(5000)
  await page.setContent('<style>body{margin:16px}' + css + '</style>' + html)
  await page.addScriptTag({ content: code })
  return page
}
const mount = (page) =>
  page.evaluate(() => {
    const mounted = relay.mountExplorer(document.querySelector('section'))
    if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics))
    window.explorer = mounted.value
  })

test('a type that is the name of something every object has is mounted and removed as a plain still', async (t) => {
  const page = await openPage(t)
  const results = await page.evaluate(() =>
    ['__proto__', 'constructor', 'toString'].map((type) => {
      const figure = document.querySelector('figure').cloneNode(true)
      figure.dataset.type = type
      document.body.append(figure)
      const mounted = relay.mount(figure)
      if (mounted.ok) mounted.value.destroy()
      return mounted.ok
    }))
  assert.deepEqual(results, [true, true, true])
})

test('a still gets its behavior when it is shown, while the way to open views is there, and loses it when it is left', async (t) => {
  const page = await openPage(t)
  await page.evaluate(() => {
    window.calls = []
    const [, inside] = document.querySelectorAll('figure')
    inside.dataset.type = 'gantt'
    relay.registerStill('gantt', (figure) => {
      const session = () => relay.sessions.get(figure.closest('section'))
      calls.push(['shown', figure === inside, session()?.current()])
      return () => calls.push(['left', figure === inside])
    })
  })
  await mount(page)
  assert.deepEqual(await page.evaluate(() => calls), [])
  assert.equal(await page.evaluate(() => explorer.open('shop.b').ok), true)
  assert.deepEqual(await page.evaluate(() => calls), [['shown', true, 'shop.b']])
  await page.evaluate(() => explorer.open('shop'))
  assert.deepEqual(await page.evaluate(() => calls.slice(1)), [['left', true]])
  await page.evaluate(() => explorer.destroy())
  assert.deepEqual(
    await page.evaluate(() => [calls.length, relay.sessions.has(document.querySelector('section'))]),
    [2, false],
  )
})

test('a page with a plan loads its code', async (t) => {
  const page = await openPage(t)
  const load = () => page.evaluate(async () => [(await relay.loadPlayers(document.body)).ok, Object.keys(relay.stills)])
  assert.deepEqual(await load(), [true, []])
  await page.evaluate(() => (document.querySelector('figure').dataset.type = 'gantt'))
  assert.deepEqual(await load(), [true, ['gantt']])
})

/** Puts the phone's drawing of the first view in a section that opens, the way a long plan is written. */
const intoSection = (page) =>
  page.evaluate(() => {
    const svg = document.querySelector('.relay-map > svg[data-layout=compact]')
    const sections = document.createElement('div')
    sections.id = svg.id
    sections.dataset.layout = 'compact'
    sections.innerHTML = '<details open><summary>Payments</summary></details>'
    svg.removeAttribute('id')
    svg.replaceWith(sections)
    sections.firstChild.append(svg)
  })

test('a part in a closed section has no button, and has it over the part again when the section opens', async (t) => {
  const page = await openPage(t)
  await intoSection(page)
  await mount(page)
  const button = page.getByRole('button', { name: 'Explore Payments', exact: true })
  const above = async () => {
    const face = await page.locator('details [data-node=b] .face').first().boundingBox()
    const { y, height } = await button.boundingBox()
    return Math.abs(y + height / 2 - (face.y + face.height / 2)) < 1
  }
  assert.equal(await above(), true)
  await page.locator('summary').click()
  await button.waitFor({ state: 'hidden' })
  await page.locator('summary').click()
  await button.waitFor()
  assert.equal(await above(), true)
})

test('a view opened from a drawing in sections comes without a zoom', async (t) => {
  const page = await openPage(t, { reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await intoSection(page)
  await mount(page)
  await page.getByRole('button', { name: 'Explore Payments', exact: true }).click()
  assert.equal(await page.evaluate(() => explorer.current()), 'shop.b')
  assert.deepEqual(errors, [])
})
