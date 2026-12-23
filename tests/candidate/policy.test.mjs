/**
 * Hosts the packed web build on a static server with the documented content policy, at the root and
 * at a nested address, and checks what a reader sees and which addresses the pages ask for.
 */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { openCandidate } from '../../scripts/candidate/open.mjs'
import { documentedPolicy, serve } from './serve.mjs'

const project = resolve(import.meta.dirname, '../..')
const directory = process.env.RELAY_CANDIDATE ?? '.qa/candidate'
const nestedBase = '/docs/tools/relay/'
let candidate, browser

before(async () => {
  candidate = await openCandidate(directory)
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  await candidate?.close()
})

/**
 * Opens one page of the web build and records its problems for the whole visit.
 * A blocked address never becomes a request, so policy reports count as well as requests.
 */
async function visit(t, name, { javaScriptEnabled = true, ...hosting } = {}) {
  const host = await serve({ directory: candidate.web, ...hosting })
  t.after(host.close)
  const context = await browser.newContext({ viewport: { width: 1280, height: 820 }, javaScriptEnabled })
  t.after(() => context.close())
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  const requests = []
  const problems = []
  page.on('request', (request) => {
    requests.push(request.url())
    if (!request.url().startsWith(host.url)) problems.push('outside the base path: ' + request.url())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  await page.goto(host.url + name)
  return { page, host, requests, problems }
}

const playgroundReady = (page) => page.getByRole('status').getByText('Up to date', { exact: true }).waitFor()

test('the install guide and the preview server state the policy these checks use', () => {
  for (const file of [join(resolve(project, directory), 'INSTALL.md'), join(project, 'scripts/web/server.mjs')])
    assert.ok(readFileSync(file, 'utf8').includes(documentedPolicy), file)
})

for (const base of ['/', nestedBase]) {
  test(`the app at ${base} reads a mixed article and applies a Playground edit to it`, async (t) => {
    const { page, host, requests, problems } = await visit(t, '', { base })
    await playgroundReady(page)
    await page.getByRole('link', { name: 'Read', exact: true }).click()
    const article = page.locator('#article')
    await article.getByRole('button', { name: 'Edit diagram' }).nth(3).waitFor()
    assert.deepEqual(await article.locator('h1, h2:not(figure *)').allInnerTexts(), [
      'How a receipt reaches the customer',
      'When delivery is delayed',
      'Check the result',
      'Related sequence',
    ])
    assert.equal(await article.locator('figure:visible').count(), 4)
    assert.equal(await article.getByText('receipt.delivered', { exact: true }).isVisible(), true)
    assert.equal(await article.locator('svg:visible').getByText('Accepted', { exact: true }).isVisible(), true)

    await article.getByRole('button', { name: 'Edit diagram' }).nth(1).click()
    const source = page.getByRole('textbox', { name: 'Diagram source' })
    await source.fill((await source.inputValue()).replace('[Mailer]', '[Courier]'))
    await page.locator('#playground svg:visible').getByText('Courier', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await article.locator('svg:visible').getByText('Courier', { exact: true }).waitFor()

    assert.ok(requests.includes(host.url + 'worker.js'), requests.join('\n'))
    assert.deepEqual(problems, [])
  })

  test(`embed.html at ${base} starts playback`, async (t) => {
    const { page, problems } = await visit(t, 'embed.html', { base })
    await page.getByRole('button', { name: 'Play from start', exact: true }).click()
    await page.getByRole('button', { name: 'Pause', exact: true }).waitFor()
    assert.deepEqual(problems, [])
  })
}

test('embed.html keeps its drawing and written steps with scripts disabled', async (t) => {
  const { page, problems } = await visit(t, 'embed.html', { javaScriptEnabled: false })
  await page.getByRole('heading', { name: 'What happens when a card payment times out?' }).waitFor()
  assert.equal(await page.locator('.relay-map svg:visible').first().isVisible(), true)
  assert.match(await page.locator('main').innerText(), /The provider times out and the order stays open/)
  assert.deepEqual(problems, [])
})

test('a policy without worker-src still renders, because script-src covers the worker', async (t) => {
  const policy = documentedPolicy.replace("worker-src 'self'; ", '')
  assert.notEqual(policy, documentedPolicy)
  const { page, host, requests, problems } = await visit(t, '', { policy })
  await playgroundReady(page)
  assert.equal(await page.locator('#playground .relay-map svg:visible').count(), 1)
  assert.ok(requests.includes(host.url + 'worker.js'))
  assert.deepEqual(problems, [])
})

test('a policy that forbids workers shows a named error in the Playground and in Read', async (t) => {
  const policy = documentedPolicy.replace("worker-src 'self'", "worker-src 'none'")
  const { page } = await visit(t, '', { policy })
  const message = 'Local diagram rendering failed.'
  await page.locator('#playground').getByText(message).first().waitFor()
  await page.getByRole('link', { name: 'Read', exact: true }).click()
  await page.getByRole('alert').getByText(message).waitFor()
})

test("a policy without 'unsafe-inline' styles leaves the app and embed.html readable", async (t) => {
  const policy = documentedPolicy.replace(" 'unsafe-inline'", '')
  assert.notEqual(policy, documentedPolicy)
  const app = await visit(t, '', { policy })
  await playgroundReady(app.page)
  assert.equal(await app.page.locator('#playground .relay-map svg:visible').count(), 1)

  const embed = await visit(t, 'embed.html', { policy })
  await embed.page.getByRole('button', { name: 'Play from start', exact: true }).waitFor()
  assert.equal(await embed.page.locator('.relay-map svg:visible').first().isVisible(), true)
  assert.deepEqual(app.problems, [])
  // Only the page margins and colors in embed.html are inline. Figures use the linked stylesheet.
  assert.equal(embed.problems.length, 1, embed.problems.join('\n'))
  assert.match(embed.problems[0], /inline style/)
})

test('a root-absolute asset address is caught at a nested address', async (t) => {
  const change = (name, text) => (name === 'index.html' ? text.replace('"./app.css"', '"/app.css"') : text)
  const { page, host, problems } = await visit(t, '', { base: nestedBase, change })
  await playgroundReady(page)
  assert.ok(problems.includes('outside the base path: ' + new URL('/app.css', host.url)), problems.join('\n'))
})

test('a remote font in the stylesheet is caught', async (t) => {
  const font = 'https://fonts.invalid/brand.woff2'
  const change = (name, text) =>
    name === 'app.css' ? `${text}\n@font-face{font-family:Brand;src:url(${font})}body *{font-family:Brand!important}` : text
  const { page, problems } = await visit(t, '', { change })
  await playgroundReady(page)
  assert.ok(problems.some((problem) => problem.includes(font)), problems.join('\n'))
})
