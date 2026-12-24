/** The five types Mermaid draws, as someone meets them in Playground's examples, in Read and in VS Code. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { compileDocument } from '@steamfield/relay/markdown'
import { prepareDocument } from '@steamfield/relay/publish'
import { buildExtension } from '../apps/vscode/build.mjs'
import { webServer } from '../scripts/web/server.mjs'
import { openExtension, openWeb } from './candidate/hosts.mjs'
import { value } from './fixtures.mjs'
import { toHex } from './palettes.mjs'
import { pieSource } from './pictures-fixtures.mjs'
import { typeExamples } from './pictures-types-fixtures.mjs'

const server = webServer()
const session = {}
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  session.url = 'http://127.0.0.1:' + server.address().port + '/relay/'
  session.browser = await chromium.launch()
})
after(async () => {
  server.close()
  await session.browser?.close()
})

const startsWith = (kind) => (root) => root.views[0].picture?.kind === kind

/** Opens the first example in Playground's menu that has a diagram of this kind to look at right away. */
async function openExample(page, playground, kind) {
  await page.getByRole('link', { name: 'Playground' }).click()
  await playground.settled('ready')
  const menu = page.getByRole('combobox', { name: 'Examples' })
  const labels = await menu.locator('option:not([hidden])').allTextContents()
  for (const label of labels) {
    await menu.selectOption({ label })
    const { roots } = value(compileDocument(await playground.get('input').inputValue(), { mode: 'plain' }))
    if (roots.some(startsWith(kind))) return
  }
  assert.fail(`no example starts with a ${kind}. The menu has: ${labels.join(', ')}`)
}

for (const kind of ['pie', 'xychart', 'mindmap', 'timeline', 'gitGraph'])
  test(`Playground’s ${kind} example draws cleanly, and what it copies draws in a strict build`, async (t) => {
    const { page, playground } = await openWeb(t, session)
    await openExample(page, playground, kind)
    await page.locator('[data-pg=status]:is([data-state=ready],[data-state=error])').waitFor({ state: 'attached' })
    assert.equal(await playground.get('issues').innerText(), '')
    await playground.article.locator('figure[data-type="picture"] svg:visible').first().waitFor()
    const { roots, diagnostics } = value(await prepareDocument(await playground.copyWhole(), { strict: true }))
    assert.deepEqual(diagnostics, [])
    assert.ok(roots.some(({ views }) => views[0].scene.picture?.kind === kind), 'the copy lost its ' + kind)
  })

test('the extension’s README names the five types', () => {
  const readme = readFileSync('apps/vscode/README.md', 'utf8')
  const names = [/\bpie charts?\b/i, /\bXY charts?\b/i, /\bmindmaps?\b/i, /\btimelines?\b/i, /\bGit graphs?\b/i]
  assert.deepEqual(names.filter((name) => !name.test(readme)), [])
})

/** One file with a chart of each type. */
const article = [pieSource, ...Object.values(typeExamples).map(({ source }) => source)]
  .map((source) => '```mermaid\n' + source.trimEnd() + '\n```\n')
  .join('\n')

/** For each drawing on the page: the layout shown, and the color of a word that only this one has. */
async function drawings(container) {
  const shown = container.locator('figure[data-type="picture"] svg[data-layout]:visible')
  await shown.nth(4).waitFor()
  const found = []
  for (const [i, words] of ['Late parcel [42]', 'Goal', 'Our shop', 'The website opens', 'Basket'].entries()) {
    const word = shown.nth(i).getByText(words, { exact: true }).first()
    assert.ok(await word.isVisible(), words)
    const ink = toHex(await word.evaluate((text) => getComputedStyle(text).fill))
    found.push([await shown.nth(i).getAttribute('data-layout'), words, ink])
  }
  return found
}
/** On a phone each has its narrow drawing, in the light inks that Relay writes with on dark. */
const onDarkPhone = [
  ['compact', 'Late parcel [42]', '#d4e0da'],
  ['compact', 'Goal', '#d4e0da'],
  ['compact', 'Our shop', '#edf3f0'],
  ['compact', 'The website opens', '#edf3f0'],
  ['compact', 'Basket', '#edf3f0'],
]

test('Read draws all five on a dark phone', async (t) => {
  const { page, read } = await openWeb(t, session, { theme: 'dark' })
  await page.setViewportSize({ width: 375, height: 800 })
  await read.open(article)
  assert.equal(await page.locator('#issues').innerText(), '')
  assert.deepEqual(await drawings(read.article), onDarkPhone)
})

test('the VS Code preview draws all five in a narrow, dark panel', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'relay-apps-pictures-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const extension = join(folder, 'relay.vsix')
  await buildExtension({ output: extension })
  const host = { ...session, candidate: { extension } }
  const preview = await openExtension(t, host, article, { theme: 'dark' })
  await preview.article.page().setViewportSize({ width: 375, height: 800 })
  assert.deepEqual(preview.seen.problems, [])
  assert.deepEqual(await drawings(preview.article), onDarkPhone)
})
