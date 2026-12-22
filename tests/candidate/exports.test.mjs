/** Checks that an exported SVG shows the outcome someone selected, from every place that can export one. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fences, openExtension, openWeb, startSession, visit } from './hosts.mjs'

const shop = readFileSync('Examples/shop.md', 'utf8')
const foreman = fences(readFileSync('Scenarios.md', 'utf8'))[1].text
const renamed = foreman.replace('[site-commands]', '[site-inbox]')
const heldCaption = 'Foreman holds one question while site-console and site-e2e continue'
const resumeCaption = 'Claude answers and Foreman releases site-commands'

let session
before(async () => {
  session = await startSession()
})
after(() => session?.close())

const step = (article, name) => article.locator('.relay-steps').getByRole('button', { name, exact: true })
const plainText = (markup) => markup.replace(/<[^>]+>/g, '').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&')

/** Returns what a sighted reader and a screen reader each get from an SVG file. */
function contents(svg) {
  return {
    words: [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map(([, text]) => plainText(text)),
    description: plainText(svg.match(/<desc[^>]*>([\s\S]*?)<\/desc>/)[1]),
  }
}

/** Selects a step and lets its own animation finish. */
async function select(article, name) {
  await step(article, name).click()
  await article.getByRole('button', { name: /^(Continue|Replay)$/ }).waitFor()
}

/** Plays on until the story is at least at `milliseconds`. */
async function continueTo(article, milliseconds) {
  await article.getByRole('button', { name: 'Continue' }).click()
  const time = await article.getByRole('slider', { name: 'Playback time in milliseconds' }).elementHandle()
  await article.page().waitForFunction(([slider, target]) => slider.valueAsNumber >= target, [time, milliseconds])
}

/** Opens the document in Playground at the width the extension exports, so both files can be compared. */
async function widePlayground(t, markdown) {
  const web = await openWeb(t, session)
  await web.playground.paste(markdown)
  await web.playground.get('expand').click()
  await web.playground.get('still').getByText(/ · wide$/).waitFor()
  return web
}

test('Playground and the panel export the same held question, even after playback has moved on', async (t) => {
  const { playground } = await widePlayground(t, foreman)
  await select(playground.article, 'Held')
  await continueTo(playground.article, 11700)
  assert.equal(await step(playground.article, 'Resume').getAttribute('aria-current'), 'step')
  const file = await playground.downloadSvg()
  assert.equal(file.name, 'diagram-held-light-wide.svg')

  const extension = await openExtension(t, session, foreman)
  await select(extension.article, 'Held')
  await extension.exportFromPanel()
  assert.deepEqual(extension.seen.saved, [file.text])
  assert.deepEqual(extension.seen.prompts, ['Export Diagram · line 1 · held · light · wide?'])

  const { words, description } = contents(file.text)
  for (const label of ['Needs an answer', 'Question held', 'Review question', 'Build console', 'Browser tests'])
    assert.ok(words.includes(label), label)
  assert.ok(description.includes(heldCaption))
  assert.ok(description.endsWith('site-console — running, Build console. site-commands — waiting, Needs an answer. site-e2e — running, Browser tests'))
})

test('Resume exports the renamed worker and both answer hops, and reopening returns to the held poster', async (t) => {
  const { read, playground } = await widePlayground(t, renamed)
  await select(playground.article, 'Resume')
  await continueTo(playground.article, 12400)
  const file = await playground.downloadSvg()
  assert.equal(file.name, 'diagram-resume-light-wide.svg')

  const extension = await openExtension(t, session, foreman)
  await extension.edit(renamed)
  await select(extension.article, 'Resume')
  await continueTo(extension.article, 12400)
  await extension.exportFromPanel()
  assert.deepEqual(extension.seen.saved, [file.text])

  const { words, description } = contents(file.text)
  assert.ok(words.includes('Answer') && words.includes('Resume') && words.includes('site-inbox'))
  assert.ok(!words.includes('site-commands') && !words.includes('Waiting') && !words.includes('Needs an answer'))
  const hops = ['Claude Code → Foreman daemon · Answer · Delivered', 'Foreman daemon → site-inbox · Resume · Delivered']
  const [answer, resumed] = hops.map((hop) => description.indexOf(hop))
  assert.ok(description.includes(resumeCaption) && answer > 0 && resumed > answer, description)
  assert.match(description, /site-inbox — running, Update commands\. site-e2e — running, Browser tests$/)

  const reopened = await openExtension(t, session, extension.document.getText())
  await read.open(extension.document.getText())
  for (const diagrams of [await read.diagrams(), await reopened.diagrams()])
    assert.deepEqual(diagrams.map(({ poster }) => poster), [heldCaption])
})

test('an untouched story exports its poster from Playground, the panel and the editor', async (t) => {
  const { playground } = await widePlayground(t, foreman)
  assert.equal(await playground.get('still').innerText(), 'diagram · held (poster) · light · wide')
  const file = await playground.downloadSvg()
  assert.equal(file.name, 'diagram-poster-light-wide.svg')
  assert.ok(contents(file.text).description.includes(heldCaption))
  const extension = await openExtension(t, session, foreman)
  await extension.exportFromPanel()
  await extension.exportFromEditor('site-commands')
  assert.deepEqual(extension.seen.saved, [file.text, file.text])
})

test('with the cursor in Shop, the panel exports the Retries attempt and the editor exports Shop', async (t) => {
  const { playground } = await widePlayground(t, shop)
  const root = await playground.downloadSvg()
  await visit(playground.article, 'Retries')
  await select(playground.article.locator('figure:not([data-relay-away])'), 'Attempt')
  const attempt = await playground.downloadSvg()
  assert.deepEqual([root.name, attempt.name], ['shop-poster-light-wide.svg', 'shop.payments.retry-attempt-light-wide.svg'])

  const extension = await openExtension(t, session, shop)
  await visit(extension.article, 'Retries')
  await select(extension.article.locator('figure:not([data-relay-away])'), 'Attempt')
  await extension.exportFromEditor('orders[Orders]')
  await extension.exportFromPanel()
  assert.deepEqual(extension.seen.prompts, [
    'Export shop · poster · light · wide?',
    'Export shop.payments.retry · attempt · light · wide?',
  ])
  assert.deepEqual(extension.seen.saved, [root.text, attempt.text])

  const retries = contents(attempt.text)
  assert.ok(retries.words.includes('Retry worker'))
  assert.match(retries.description, /Retry worker → Card provider · Charge · Delivered/)
  assert.match(retries.description, /Pending charges — done\. Retry worker — running$/)
  assert.match(contents(root.text).description, /Orders — waiting, Order open\. Payments — waiting, Retry scheduled$/)
})

for (const [origin, save] of [
  ['the panel', (extension) => extension.exportFromPanel()],
  ['the editor', (extension) => extension.exportFromEditor('site-commands')],
])
  test(`an export from ${origin} is refused when the source changes while its save dialog is open`, async (t) => {
    const extension = await openExtension(t, session, foreman)
    extension.whileSaving(() => extension.edit(renamed))
    await save(extension)
    assert.equal(extension.seen.prompts.length, 1)
    assert.deepEqual(extension.seen.saved, [])
    assert.deepEqual(extension.seen.warnings, ['The diagram changed. Select the current diagram and export again.'])
  })
