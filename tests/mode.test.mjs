/** Light, dark and automatic colors across exports, publications and the reader. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import stringify from 'rehype-stringify'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { drawView, renderSheet } from '@steamfield/relay/author'
import { prepareDocument, remarkRelay } from '@steamfield/relay/publish'
import { renderMarkdown } from '@steamfield/relay/reader'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { document as example, value } from './fixtures.mjs'

const checkout = example('Examples/checkout')
const { roots } = value(await prepareDocument(checkout))
const { scene } = roots[0].views[0]
const figure = (options) => renderFigure(scene, { instanceId: 'shop', ...options })
const remark = (options) =>
  unified().use(remarkParse).use(remarkRelay, options).use(remarkRehype).use(stringify).process(checkout)

const invalid = [{ mode: 'sepia' }, { mode: null }, { theme: 'dark' }]
function refused(result, options) {
  assert.equal(result.ok, false)
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['E_INPUT'])
  const [{ message, repair }] = result.diagnostics
  assert.match(message + ' ' + repair, /\bmode\b/)
  if ('theme' in options) {
    assert.match(repair, /\bmode\b/)
    assert.doesNotMatch(repair, /\btheme\b/)
  }
}

for (const options of invalid) {
  const label = JSON.stringify(options)
  for (const [name, call] of [
    ['renderSvg', () => renderSvg(scene, options)],
    ['renderFigure', () => figure(options)],
    ['renderSheet', () => renderSheet(roots, options)],
    ['drawView', () => drawView(roots, options)],
    ['prepareDocument', () => prepareDocument(checkout, options)],
    ['renderMarkdown', () => renderMarkdown(checkout, options)],
  ]) {
    test(name + ' refuses ' + label, async () => refused(await call(), options))
  }
  test('remark fails the file and names mode for ' + label, async () => {
    await assert.rejects(remark(options), { ruleId: 'E_INPUT', message: /\bmode\b/ })
  })
}

for (const [options, paper] of [[{}, '#ffffff'], [{ mode: 'light' }, '#ffffff'], [{ mode: 'dark' }, '#141b19']]) {
  test('sheet pictures and single views use ' + paper + ' with ' + JSON.stringify(options), () => {
    const sheet = value(renderSheet(roots, options))
    for (const picture of [sheet.pictures[0], value(drawView(roots, options))]) {
      assert.equal(picture.html.match(/<rect [^>]*fill="([^"]+)" data-fill="paper"/)?.[1], paper)
    }
  })
}

function figureModes(html) {
  return Array.from(html.matchAll(/<figure\b[^>]*>/g), ([tag]) => tag.match(/data-mode="([^"]+)"/)?.[1])
}

for (const mode of [undefined, 'auto', 'dark', 'light']) {
  const options = mode ? { mode } : {}
  const expected = mode ?? 'auto'
  const label = mode ?? 'the default mode'
  test('a standalone figure uses ' + label, () => {
    assert.deepEqual(figureModes(value(figure(options))), [expected])
  })
  test('every figure inside a section uses ' + label, async () => {
    const [root] = value(await prepareDocument(checkout, options)).roots
    assert.match(root.html, /^<section\b/)
    assert.deepEqual(figureModes(root.html), [expected, expected])
  })
  test('the article and both of its figures use ' + label, async () => {
    const { html } = value(await renderMarkdown(checkout, options))
    assert.equal(html.match(/<article [^>]*data-mode="([^"]+)"/)?.[1], expected)
    assert.deepEqual(figureModes(html), [expected, expected])
  })
  test('remark publishes both figures in ' + label, async () => {
    assert.deepEqual(figureModes(String(await remark(options))), [expected, expected])
  })
}

test('the old Tailwind stylesheet name is no longer exported', () => {
  assert.throws(() => import.meta.resolve('@steamfield/relay/theme.css'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' })
})

let browser, bundle
after(() => browser?.close())
async function open(t) {
  browser ??= await chromium.launch()
  bundle ??= await build({
    stdin: {
      contents: "export { mountReader } from '@steamfield/relay/reader'; export { mount } from '@steamfield/relay/player'",
      resolveDir: process.cwd(),
    },
    bundle: true, format: 'iife', globalName: 'Relay', write: false,
  })
  const page = await browser.newPage({ colorScheme: 'dark' })
  t.after(() => page.close())
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  return page
}

for (const options of invalid) {
  test('mountReader refuses ' + JSON.stringify(options), async (t) => {
    const page = await open(t)
    const mounted = await page.evaluate((options) => Relay.mountReader(document.body, options), options)
    refused(mounted, options)
  })
  test('a reader update refuses ' + JSON.stringify(options), async (t) => {
    const page = await open(t)
    const update = await page.evaluate(async (options) => {
      const reader = Relay.mountReader(document.body).value
      const updated = await reader.update('Hello', options)
      reader.destroy()
      return updated
    }, options)
    refused(update, options)
  })
}

test('a reader update changes the mode for one article, then returns to the mounted mode', async (t) => {
  const page = await open(t)
  const modes = await page.evaluate(async () => {
    const modes = []
    for (const settings of [{}, { mode: 'light' }]) {
      const reader = Relay.mountReader(document.body, settings).value
      for (const update of [{ mode: 'dark' }, {}]) {
        const article = await reader.update('Hello', update)
        if (!article.ok) return article.diagnostics
        modes.push(document.querySelector('article').dataset.mode)
      }
      reader.destroy()
    }
    return modes
  })
  assert.deepEqual(modes, ['dark', 'auto', 'dark', 'light'])
})

test('a player refuses a figure with a missing or unknown mode', async (t) => {
  const page = await open(t)
  await page.setContent(value(figure()))
  const results = await page.locator('figure').evaluate((figure) => {
    const attempt = () => {
      const mounted = Relay.mount(figure)
      if (!mounted.ok) return mounted.diagnostics[0].code
      mounted.value.destroy()
      return 'mounted'
    }
    const valid = attempt()
    delete figure.dataset.mode
    const missing = attempt()
    figure.dataset.mode = 'sepia'
    return [valid, missing, attempt()]
  })
  assert.deepEqual(results, ['mounted', 'E_PAYLOAD', 'E_PAYLOAD'])
})

test('automatic mode gives skipped messages dark lettering and outlines on a dark page', async (t) => {
  const page = await open(t)
  const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
  const story = checkout.replace('%%@step charge', '%%@poster answer\n  %%@step charge')
  const [{ html }] = value(await prepareDocument(story, { strict: true })).roots
  await page.setContent('<style>' + css + '</style>' + html)
  for (const [selector, property, color] of [
    ['text[data-fill=quiet]', 'fill', 'rgb(143, 163, 154)'],
    ['[data-stroke=quiet]', 'stroke', 'rgb(76, 92, 85)'],
  ]) {
    const colors = await page.locator(selector).evaluateAll(
      (marks, property) => [...new Set(marks.map((mark) => getComputedStyle(mark)[property]))], property,
    )
    assert.deepEqual(colors, [color], property)
  }
})
