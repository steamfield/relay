/** Proves that every recovery story tells the same facts in three tools and gives nothing away. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { compile } from 'relay-diagrams'
import { buildRecovery } from '../pilot/recovery/build.mjs'
import { references } from '../pilot/recovery/lib/rules.mjs'
import { pilotServer } from '../scripts/pilot/server.mjs'
import { cases, value } from './fixtures.mjs'

const recovery = join(import.meta.dirname, '../pilot/recovery')
const factsDirectory = join(import.meta.dirname, '../pilot/facts')
const stories = ['practice', 'rr-1', 'rr-2', 'rr-3', 'foreman-1', 'foreman-2', 'foreman-3']
// Building needs the comparison tools, which npm ci does not install.
const skip = !existsSync(join(import.meta.dirname, '../pilot/tools/node_modules')) && 'run npm run pilot:tools first'
const contentWidths = [680, 328]
const pageMargins = 32

const readFacts = async (story) => JSON.parse(await readFile(join(factsDirectory, `${story}.json`), 'utf8'))

async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'recovery-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

let server, browser, origin
before(async () => {
  server = pilotServer()
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${server.address().port}`
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  server?.closeAllConnections()
  server?.close()
})

/** Opens a participant page and fails the test on any script error or missing file. */
async function openPage(t, path, contentWidth = 680) {
  const page = await browser.newPage({ viewport: { width: contentWidth + pageMargins, height: 640 } })
  t.after(() => page.close())
  const problems = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) problems.push(response.url())
  })
  await page.goto(origin + path)
  return { page, problems }
}

/** The state each tool must open in, and the way back to the target step where the tool has one. */
const inspect = {
  async relay(page, facts) {
    const last = facts.steps.find(({ id }) => id === facts.opensAfter)
    await page.locator('.relay-stage').getByText(last.caption, { exact: true }).waitFor()
    const target = facts.steps.find(({ id }) => id === facts.target)
    const name = target.id[0].toUpperCase() + target.id.slice(1)
    await page.getByRole('button', { name: new RegExp(`\\b${name}\\b`) }).first().click()
    await page.locator('.relay-stage').getByText(target.caption, { exact: true }).waitFor()
  },
  async mermaid(page, facts) {
    const steps = await page.locator('.edge-step-badge').allTextContents()
    assert.deepEqual(steps.map(Number).sort(), facts.transfers.map(({ turn }) => turn).sort())
  },
  async cinegram(page, facts) {
    const slider = page.getByRole('slider').first()
    await page.locator('.dgm-pill').first().waitFor()
    const opensAt = facts.steps.find(({ id }) => id === facts.opensAfter).settled
    assert.equal(Number(await slider.inputValue()), opensAt)
    for (const { settled } of facts.steps) {
      await slider.fill(String(settled))
      const clipped = await page.evaluate(() => {
        const stage = document.querySelector('.dgm-stage').getBoundingClientRect()
        return [...document.querySelectorAll('.dgm-pill')]
          .filter((pill) => pill.getBoundingClientRect().right > stage.right || pill.getBoundingClientRect().left < stage.left)
          .map((pill) => pill.textContent)
      })
      assert.deepEqual(clipped, [], `statuses cut off at ${settled} ms`)
    }
  },
}

for (const story of stories)
  for (const width of contentWidths)
    test(`${story} shows the same story in every tool at ${width} px`, async (t) => {
      const facts = await readFacts(story)
      const texts = []
      for (const [tool, name] of Object.entries(facts.pages)) {
        const { page, problems } = await openPage(t, `/recovery/pages/${name}.html`, width)
        const figure = page.locator('#figure')
        for (const label of Object.values(facts.participants))
          await figure.getByText(label).first().waitFor({ state: 'attached' })
        await inspect[tool](page, facts)
        const layout = await page.evaluate(() => ({
          figure: document.querySelector('#figure').getBoundingClientRect().width,
          overflow: document.documentElement.scrollWidth - innerWidth,
        }))
        assert.deepEqual(layout, { figure: width, overflow: 0 }, name)
        assert.equal(await page.title(), facts.title)
        assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), facts.title)
        assert.doesNotMatch(await page.locator('body').innerText(), /relay|mermaid|cinegram/i)
        texts.push(await page.locator('#text').innerHTML())
        assert.deepEqual(problems, [], name)
      }
      assert.equal(texts.length, 3)
      assert.equal(new Set(texts).size, 1, 'accompanying text differs between tools')
    })

test('the story list opens every page without naming a tool', async (t) => {
  const { page } = await openPage(t, '/recovery/index.html')
  const links = await page.getByRole('link').evaluateAll((all) => all.map((link) => new URL(link.href).pathname))
  const facts = await Promise.all(stories.map(readFacts))
  const expected = facts.flatMap(({ pages }) => Object.values(pages).map((name) => `/recovery/pages/${name}.html`))
  assert.deepEqual(links.sort(), expected.sort())
  assert.doesNotMatch(await page.content(), /relay|mermaid|cinegram/i)
})

test('sources, facts and build scripts are not served', async () => {
  for (const path of ['/recovery/rr-1/relay.md', '/recovery/rr-1/mermaid.mmd', '/recovery/rr-1/cinegram.dgm', '/recovery/rr-1/text.md', '/recovery/build.mjs', '/facts/rr-1.json'])
    assert.equal((await fetch(origin + path)).status, 404, path)
})

test('the committed pages are what the sources build', { skip }, async (t) => {
  const output = join(await temporaryDirectory(t), 'pages')
  await buildRecovery({ output })
  const files = async (directory) => (await readdir(directory, { recursive: true })).sort()
  assert.deepEqual(await files(output), await files(join(recovery, 'pages')))
  for (const file of (await files(output)).filter((name) => name.includes('.')))
    assert.ok((await readFile(join(output, file))).equals(await readFile(join(recovery, 'pages', file))), `${file} is stale. Run node pilot/recovery/build.mjs.`)
})

test('reference sizes match the canonical stories', async () => {
  for (const [name, expected] of Object.entries(references)) {
    const { steps, total } = value(await compile(cases[name])).story
    const transfers = steps.flatMap(({ timed }) => timed).flatMap((phase) => phase.transfers).length
    assert.deepEqual({ steps: steps.length, transfers, total }, expected)
  }
})

/** Builds a copy of one story after replacing text in one of its files. */
async function buildEdited(t, story, file, from, to) {
  const root = await temporaryDirectory(t)
  const facts = join(root, 'facts')
  await cp(join(recovery, story), join(root, story), { recursive: true })
  await cp(join(factsDirectory, `${story}.json`), join(facts, `${story}.json`))
  const path = file === 'facts' ? join(facts, `${story}.json`) : join(root, story, file)
  const source = await readFile(path, 'utf8')
  assert.ok(source.includes(from), `${file} no longer contains ${from}`)
  await writeFile(path, source.replace(from, to))
  const output = join(root, 'pages')
  await cp(join(recovery, 'client'), output, { recursive: true })
  return { output, build: buildRecovery({ stories: root, facts, output }) }
}

const rejected = [
  ['a recipient changed only in Relay', 'relay.md', 'send docs -> oak', 'send docs -> cedar', /rr-1: relay disagrees.*transfer 9 recipient/],
  ['a recipient changed only in Mermaid', 'mermaid.mmd', 'm10@-->|Lock| birch', 'm10@-->|Lock| cedar', /rr-1: mermaid disagrees.*link/],
  ['a recipient changed only in Cinegram', 'cinegram.dgm', 'flow docs -> oak', 'flow docs -> cedar', /rr-1: cinegram disagrees.*transfer 9 recipient/],
  ['a Cinegram event moved by 500 ms', 'cinegram.dgm', 'flow login -> cedar { label: "Lock", dur: 700ms }', 'wait 500ms\n      flow login -> cedar { label: "Lock", dur: 700ms }', /rr-1: cinegram disagrees.*transfer 7 departure.*10900.*11400/],
  ['a message label changed in Mermaid', 'mermaid.mmd', '|Failed|', '|Passed|', /rr-1: mermaid disagrees.*label/],
  ['a participant renamed in Cinegram', 'cinegram.dgm', '[Docs agent]', '[Doc agent]', /rr-1: cinegram disagrees.*participant docs/],
  ['a refusal drawn as a delivery', 'mermaid.mmd', '--x|Locked|', '-->|Locked|', /rr-1: mermaid disagrees.*refused/],
  ['a status changed in Cinegram', 'cinegram.dgm', 'badge: "Retry pending"', 'badge: "Queued"', /rr-1: cinegram disagrees.*status 2 text/],
  ['a lock holder left out of Relay', 'relay.md', '  %%@owner birch search\n', '', /rr-1: relay disagrees.*birch status/],
  ['a different opening moment in Cinegram', 'cinegram.dgm', 'poster: 18000ms', 'poster: 15500ms', /rr-1: cinegram disagrees.*opening time/],
  ['text that leaves out who holds a host', 'text.md', 'each held by Cart agent', 'all busy', /rr-1: step 1 of text\.md.*held by Cart agent/],
  ['a Relay source that does not compile', 'relay.md', 'send docs -> oak', 'send nobody -> oak', /rr-1: relay\.md line \d+ failed/],
  ['a Mermaid source that does not parse', 'mermaid.mmd', 'flowchart LR', 'flowchrt LR', /rr-1: mermaid\.mmd failed/],
  ['a Cinegram source that does not lint', 'cinegram.dgm', 'set docs', 'set nobody', /rr-1: cinegram\.dgm failed/],
  ['a title that names the answer', 'facts', '"title": "Story 1"', '"title": "Docs agent moves to oak"', /rr-1: the title.*gives away/],
  ['a title that names the tool', 'facts', '"title": "Story 1"', '"title": "Story 1 in Relay"', /rr-1: the title.*gives away "relay"/],
  ['a page name that names the tool', 'facts', '"mermaid": "1-b"', '"mermaid": "1-mermaid"', /rr-1: the page name.*gives away "mermaid"/],
  ['a question that names a participant', 'facts', 'An agent was turned away', 'Docs agent was turned away', /rr-1: the question.*gives away "Docs agent"/],
  ['an answer key that leaves out someone who took part', 'facts', '      "cedar",\n      "oak"\n', '      "cedar"\n', /rr-1: the expected participants and the "next" step differ on oak/],
  ['a story that opens on its own answer', 'facts', '"opensAfter": "arrive"', '"opensAfter": "next"', /rr-1: it opens after "next"/],
  ['a story more than a tenth longer than its reference', 'facts', '"total": 20500', '"total": 23000', /rr-1: total is 23000/],
]
for (const [name, file, from, to, message] of rejected)
  test(`the build stops on ${name}`, { skip }, async (t) => {
    const { output, build } = await buildEdited(t, 'rr-1', file, from, to)
    await assert.rejects(build, message)
    // The directory held these files before the build, so a failed build must leave exactly them.
    assert.deepEqual((await readdir(output)).sort(), ['figure.mjs', 'page.css', 'player.mjs'])
  })

test('a Cinegram event within 50 ms of the Relay time is accepted', { skip }, async (t) => {
  const { output, build } = await buildEdited(
    t, 'rr-1', 'cinegram.dgm',
    'flow login -> cedar { label: "Lock", dur: 700ms }',
    'wait 40ms\n      flow login -> cedar { label: "Lock", dur: 660ms }',
  )
  assert.deepEqual((await build).sort(), ['1-a', '1-b', '1-c'])
  assert.deepEqual((await readdir(output)).sort(), ['1-a.html', '1-b.html', '1-c.html', 'assets'])
})
