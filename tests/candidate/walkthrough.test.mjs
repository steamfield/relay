/** Follows one Markdown document through every host and checks that it keeps its bytes and its meaning. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fences, openExtension, openPage, openRemark, openWeb, readFigures, startSession, visit } from './hosts.mjs'
import { serve } from './serve.mjs'

const mixed = readFileSync('Examples/relay-walkthrough.md', 'utf8')
const shop = readFileSync('Examples/shop.md', 'utf8')
const [rr, foreman] = fences(readFileSync('Scenarios.md', 'utf8')).map(({ text }) => `# Story\n\n${text}\n\nThe end.\n`)
const windows = (markdown) => markdown.replaceAll('\n', '\r\n')

let session
before(async () => {
  session = await startSession()
})
after(() => session?.close())

/** Reads the promises an author made in each diagram Relay draws straight from its source. */
function authored(markdown) {
  return fences(markdown)
    .filter(({ text }) => /%%@relay 1|^sequenceDiagram$/m.test(text))
    .map(({ text, range }) => {
      const steps = [...text.matchAll(/%%@step (\w+) "([^"]*)"/g)].map(([, id, caption]) => ({ id, caption }))
      const poster = text.match(/%%@poster (\w+)/)?.[1] ?? steps[0]?.id
      return {
        range,
        captions: steps.map(({ caption }) => caption),
        poster: steps.find(({ id }) => id === poster)?.caption ?? null,
      }
    })
}

const promises = (diagrams) =>
  diagrams.map(({ range, transcript, poster }) => ({ range, captions: transcript.map(({ caption }) => caption), poster }))
// Read explains a problem in words and leaves out its code.
const withoutCodes = (diagrams) =>
  diagrams.map((diagram) => ({ ...diagram, diagnostics: diagram.diagnostics.map(({ code, ...item }) => item) }))
// A static build has no source panel, so a nested view's own lines are not published.
const withoutNestedRanges = (diagrams) =>
  diagrams.map((diagram) => (diagram.path?.includes('.') ? { ...diagram, range: null } : diagram))

/** Opens the document in all four hosts and returns what Read shows, once the others agree with it. */
async function sameInEveryHost(t, markdown, options) {
  const { read, playground } = await openWeb(t, session, options)
  await read.open(markdown)
  const expected = await read.diagrams()
  await playground.paste(markdown)
  const extension = await openExtension(t, session, markdown, options)
  const remark = await openRemark(t, session, markdown, options)
  assert.deepEqual(withoutCodes(await playground.diagrams()), expected, 'Playground')
  assert.deepEqual(withoutCodes(await extension.diagrams()), expected, 'extension')
  assert.deepEqual(withoutCodes(await remark.diagrams()), withoutNestedRanges(expected), 'remark')
  return expected
}

for (const [name, markdown, count] of [
  ['the mixed article', mixed, 4],
  ['the nested Shop', shop, 4],
  ['the Foreman story', foreman, 1],
  ['the rr story with its lock owners', rr, 1],
])
  test(`${name} reads the same in Read, Playground, the extension and a remark build`, async (t) => {
    const diagrams = await sameInEveryHost(t, markdown)
    assert.equal(diagrams.length, count)
    assert.deepEqual(promises(diagrams), authored(markdown))
    assert.deepEqual(new Set(diagrams.map(({ mode }) => mode)), new Set(['light']))
    assert.deepEqual(diagrams.flatMap(({ diagnostics }) => diagnostics), [])
    const owners = markdown === rr ? ['Agent 1 holds m4-mini, m1-linux (done), m1-mini'] : []
    assert.deepEqual(diagrams.flatMap((diagram) => diagram.owners), owners)
  })

test('Foreman holds one question while two peers work, in the dark mode of every host', async (t) => {
  const [diagram] = await sameInEveryHost(t, foreman, { mode: 'dark' })
  assert.equal(diagram.mode, 'dark')
  assert.equal(diagram.poster, 'Foreman holds one question while site-console and site-e2e continue')
  assert.deepEqual(diagram.transcript[2], {
    caption: 'Foreman holds one question while site-console and site-e2e continue',
    events: [
      'site-commands → Foreman daemon · Ask · Delivered for attention',
      'site-commands — waiting · Needs an answer',
      'Foreman daemon — running · Question held',
      'Foreman daemon → Claude Code · Question · Delivered for attention',
      'Claude Code — running · Review question',
    ],
    outcome:
      'Claude Code — running, Review question. Foreman daemon — running, Question held. site-console — running, Build console. site-commands — waiting, Needs an answer. site-e2e — running, Browser tests',
  })
})

/** Renames one label from Read's own editor and returns the downloaded document. */
async function renameInRead(t, markdown, view, [from, to]) {
  const { page, read } = await openWeb(t, session)
  await read.open(markdown)
  const block = read.article.locator('[data-relay-block]', { hasText: from.slice(1, -1) }).first()
  if (view) await visit(block, view)
  await block.locator('xpath=following-sibling::*[1]').getByRole('button', { name: 'Edit diagram' }).click()
  const editor = page.getByLabel('Diagram source')
  await editor.fill((await editor.inputValue()).replace(from, to))
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await page.getByText('article.md · Edited', { exact: true }).waitFor()
  return read.download()
}

for (const { name, source, view, first, second } of [
  { name: 'the mixed article', source: mixed, first: ['[Mailer]', '[Courier]'], second: ['[Courier]', '[Night courier]'] },
  { name: 'Shop, edited inside Retries', source: shop, view: 'Retries', first: ['[Retry worker]', '[Retry runner]'], second: ['[Retry runner]', '[Night runner]'] },
  { name: 'Foreman', source: foreman, first: ['[site-commands]', '[site-inbox]'], second: ['[site-inbox]', '[site-mail]'] },
])
  test(`${name} keeps every other byte from Read through Playground, the extension, Read and remark`, async (t) => {
    const original = windows(source)
    const applied = await renameInRead(t, original, view, first)
    assert.deepEqual(applied, { name: 'article.revised.md', text: original.replace(...first) })

    const extension = await openExtension(t, session, applied.text)
    await extension.diagrams()
    assert.equal(extension.document.getText(), applied.text, 'previewing must not edit the document')
    await extension.edit(applied.text.replace(...second))
    const saved = extension.document.getText()
    assert.deepEqual(extension.seen.saved, [])

    // Undoing the second rename in Read shows that reopening changed no other byte.
    const undone = await renameInRead(t, saved, view, second.toReversed())
    assert.equal(undone.text, applied.text)

    const renamed = second[1].slice(1, -1)
    const reopened = await sameInEveryHost(t, saved)
    assert.deepEqual(withoutCodes(await extension.diagrams()), reopened)
    assert.deepEqual(promises(reopened), authored(original))
    const edited = reopened.find(({ relations }) => relations.includes(renamed))
    assert.ok(!JSON.stringify(edited).includes(first[0].slice(1, -1) + ' →'))
  })

test('Playground downloads a pasted Windows document byte for byte', async (t) => {
  const { playground } = await openWeb(t, session)
  await playground.paste(windows(mixed))
  assert.deepEqual(await playground.downloadMarkdown(), { name: 'relay.md', text: windows(mixed) })
})

test('Copy Markdown carries Foreman into the extension unchanged', async (t) => {
  const { playground } = await openWeb(t, session)
  await playground.paste(foreman)
  const [{ text }] = fences(foreman)
  const copied = await playground.copyWhole()
  assert.equal(copied, text)
  const extension = await openExtension(t, session, copied)
  assert.deepEqual(promises(await extension.diagrams()), authored(copied))
})

test('Copy system reopens with all four Shop views', async (t) => {
  const { read, playground } = await openWeb(t, session)
  await playground.paste(windows(shop))
  await visit(playground.article, 'Retries')
  const system = await playground.copyWhole()
  assert.equal(system, windows(shop.slice(shop.indexOf('```mermaid'), shop.lastIndexOf('```') + 3)))
  await read.open(system)
  assert.deepEqual(
    (await read.diagrams()).map(({ path }) => path),
    ['shop', 'shop.payments', 'shop.payments.retry', 'shop.orders'],
  )
})

test('a child view copied without its parents is refused as E_REFERENCE in every host', async (t) => {
  const { read, playground } = await openWeb(t, session)
  await playground.paste(shop)
  await visit(playground.article, 'Retries')
  await playground.get('single').getByText('Copy view · Requires parent views').waitFor()
  const child = await playground.copyView()
  assert.equal(child, fences(shop)[2].text)

  await playground.paste(child, 'error')
  await read.open(child)
  const extension = await openExtension(t, session, child)
  const remark = await openRemark(t, session, child)
  const refused = await playground.diagrams()
  assert.deepEqual(refused.map(({ path, diagnostics }) => [path, diagnostics.map(({ code }) => code)]), [[null, ['E_REFERENCE']]])
  assert.deepEqual(await extension.diagrams(), refused)
  assert.deepEqual(await remark.diagrams(), refused)
  assert.deepEqual(await read.diagrams(), withoutCodes(refused))
})

test('one broken story is reported at the same place everywhere and leaves its neighbors in the article', async (t) => {
  const broken = mixed.replace('%%@send worker -> provider "Busy"', '%%@send worker -> missing "Busy"')
  const { read, playground } = await openWeb(t, session)
  await read.open(broken)
  await playground.paste(broken, 'error')
  const extension = await openExtension(t, session, broken)
  const remark = await openRemark(t, session, broken)
  const expected = await read.diagrams()
  const failed = expected.filter(({ path }) => path === null)
  assert.deepEqual(failed.map(({ range, diagnostics }) => [range, diagnostics.map(({ line, column }) => [line, column])]), [
    [{ line: 15, endLine: 33 }, [[26, 21]]],
  ])
  assert.match(failed[0].diagnostics[0].message, /^Unknown node missing/)
  assert.deepEqual(expected.filter(({ path }) => path).map(({ range }) => range.line), [5, 41, 58])
  assert.deepEqual(withoutCodes(await playground.diagrams()), expected)
  assert.deepEqual(withoutCodes(await extension.diagrams()), expected)
  // A strict build publishes nothing, so only the report can agree.
  assert.deepEqual(withoutCodes(await remark.diagrams()), failed)
})

test('an invalid edit during a move between views blocks export, and its repair keeps the new view', async (t) => {
  const { page, playground } = await openWeb(t, session)
  await playground.paste(shop)
  const moving = await page.evaluate((text) => {
    const article = document.querySelector('[data-pg=article]')
    const input = document.querySelector('[data-pg=input]')
    article.querySelector('[aria-label="Explore Payments"]').click()
    const running = article.getAnimations({ subtree: true }).some((item) => item.playState === 'running')
    input.value = text
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return running
  }, shop.replace('%%@state orders running', '%%@state missing running'))
  assert.equal(moving, true)
  await playground.settled('error')
  assert.equal(await playground.article.getByText(/^Previous version/).count(), 1)
  assert.match(await playground.get('issues').innerText(), /Unknown node missing/)
  for (const name of ['svg', 'copy']) assert.equal(await playground.get(name).isDisabled(), true, name)
  // The author can still save unfinished source.
  assert.equal(await playground.get('save').isEnabled(), true)

  await playground.get('input').fill(shop)
  await playground.settled('ready')
  assert.match(await playground.get('still').innerText(), /^shop\.payments · /)
  assert.equal((await playground.downloadMarkdown()).text, shop)
})

test('one damaged player on the published article stays readable while its neighbor plays', async (t) => {
  const scene = /(data-relay-scene(?:="")?>[^<]*?)"version":1/
  const damage = (name, text) => {
    if (name !== 'relay-walkthrough.html') return text
    assert.match(text, scene)
    return text.replace(scene, '$1"version":99')
  }
  const server = await serve({ directory: session.candidate.site, change: damage })
  t.after(() => server.close())
  const { read } = await openWeb(t, session)
  await read.open(mixed)
  const page = await openPage(t, session)
  await page.goto(server.url + 'relay-walkthrough.html')
  await page.locator('p[role=status]').getByText('Receipt queue, Mailer, Mail provider: ').waitFor()

  const meaning = ({ path, poster, relations, transcript, owners }) => ({ path, poster, relations, transcript, owners })
  assert.deepEqual((await page.locator('main').evaluate(readFigures)).map(meaning), (await read.diagrams()).map(meaning))
  const [damaged, neighbor] = ['The mailer picks up the receipt', 'Order history records the delivery'].map((hasText) =>
    page.locator('figure', { hasText }),
  )
  assert.equal(await damaged.locator('.relay-controls').count(), 0)
  assert.equal(await damaged.locator('.relay-transcript').isVisible(), true)
  await neighbor.getByRole('button', { name: 'Play from start' }).click()
  await neighbor.getByRole('button', { name: 'Pause' }).waitFor()
})

test('without scripts the web app says what it needs and the published article loses nothing', async (t) => {
  const { read } = await openWeb(t, session)
  await read.open(shop)
  const page = await openPage(t, session, { javaScriptEnabled: false })
  await page.goto(session.url)
  assert.equal(await page.locator('noscript').innerText(), 'Enable JavaScript to open a local Markdown file or edit diagrams.')

  const server = await serve({ directory: session.candidate.site })
  t.after(() => server.close())
  await page.goto(server.url + 'shop.html')
  const published = (await page.locator('main').evaluate(readFigures)).map(({ title, mode, ...diagram }) => diagram)
  const expected = (await read.diagrams()).map(({ range, mode, diagnostics, ...diagram }) => diagram)
  assert.deepEqual(published, expected)
  assert.equal(await page.locator('.relay-relations').filter({ visible: true }).count(), 4)
})

const pie = '```mermaid\npie showData\n"Late parcel" : 42\n"Other" : 58\n%%@relay 1\n```\n'
for (const [host, open] of [['packed library', openRemark], ['VSIX', openExtension]])
  test('the ' + host + ' draws a pie offline', async (t) => {
    const browser = { newPage: (options) => session.browser.newPage({ ...options, offline: true }) }
    const shown = await open(t, { ...session, browser }, pie)
    if (shown.failure) throw shown.failure
    const article = shown.article ?? shown.page.locator('body')
    const chart = article.locator('figure[data-type="picture"] svg:visible').first()
    assert.ok(await chart.isVisible(), await article.innerText())
    assert.ok(await chart.getByText('Late parcel', { exact: true }).isVisible())
    assert.ok(await chart.getByText('42%', { exact: true }).isVisible())
  })
