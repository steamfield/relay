/** Exercises publication failures and diagnostics in the finished static site. */
import assert from 'node:assert/strict'
import { cp, mkdtempDisposable, readFile, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { buildSite } from '../apps/site/build.mjs'
import { pack } from './packed.mjs'

test('a strict error in the last example names the file and leaves no staged pages', async () => {
  await using work = await mkdtempDisposable(join(tmpdir(), 'relay-invalid-'))
  const project = join(import.meta.dirname, '..')
  for (const dir of ['apps/site', 'Examples'])
    await cp(join(project, dir), join(work.path, dir), { recursive: true })
  const file = join(work.path, 'Examples/relay-walkthrough.md')
  const markdown = await readFile(file, 'utf8')
  await writeFile(file, markdown.replace('%%@state worker', '%%@state wroker'))

  const library = pack(work.path)
  const output = join(work.path, 'site')
  const copy = await import(pathToFileURL(join(work.path, 'apps/site/build.mjs')))
  const before = await readdir(work.path)
  await assert.rejects(copy.buildSite({ library, output }), (error) => {
    assert.match(error.message, /Examples\/relay-walkthrough\.md.*Unknown node wroker\./)
    assert.ok(error.cause instanceof Error)
    return true
  })
  assert.deepEqual(await readdir(work.path), before)
})

test('both damaged stories appear with their diagnostics in one page status', async () => {
  await using work = await mkdtempDisposable(join(tmpdir(), 'relay-stories-'))
  const output = join(work.path, 'site')
  await buildSite({ library: pack(work.path), output })
  const file = join(output, 'relay-walkthrough.html')
  const html = await readFile(file, 'utf8')
  await writeFile(file, html.replaceAll('"version":1', '"version":99'))

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto(pathToFileURL(file).href)
    assert.deepEqual(await page.locator('p[role=status]').allInnerTexts(), [
      'Receipt queue, Mailer, Mail provider: Unsupported value or version.\n' +
      'Delivery event, Order history: Unsupported value or version.',
    ])
  } finally {
    await browser.close()
  }
})

test('the page and its figures share one background in both system themes', async () => {
  await using work = await mkdtempDisposable(join(tmpdir(), 'relay-theme-'))
  const output = join(work.path, 'site')
  await buildSite({ library: pack(work.path), output })
  const browser = await chromium.launch()
  try {
    const backgrounds = []
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({ colorScheme })
      await page.goto(pathToFileURL(join(output, 'relay-walkthrough.html')).href)
      const [body, figure] = await page.evaluate(() =>
        [document.body, document.querySelector('figure')].map((element) => getComputedStyle(element).backgroundColor),
      )
      assert.equal(body, figure, colorScheme)
      backgrounds.push(body)
    }
    assert.notEqual(backgrounds[0], backgrounds[1])
  } finally {
    await browser.close()
  }
})
