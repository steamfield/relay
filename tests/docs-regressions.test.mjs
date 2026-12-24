/** Holds the guides to the numbers and the browser code they give. `docs.test.mjs` draws their diagrams. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { serve } from './candidate/serve.mjs'
import { value } from './fixtures.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const fenced = (source) => '```mermaid\n' + source + '\n```\n'
const lines = (count, line) => Array.from({ length: count }, (_, i) => line(i)).join('\n')
const story = '\n%%@relay 1\n%%@step go "It goes"\n%%@send p0 -> p1'

const parts = (count) => 'flowchart LR\n' + lines(count, (i) => `p${i}`) + '\np0 --> p1'
const links = (count) => 'flowchart LR\n' + lines(count, (i) => `p${i % 20} --> p${(i % 20) + 1 + Math.floor(i / 20)}`)
const groups = (count) => 'flowchart LR\np0 --> p1\n' + lines(count, (i) => `subgraph g${i}\nm${i}\nend`)
const participants = (count) => 'sequenceDiagram\n' + lines(count, (i) => `participant p${i}`) + '\np0->>p1: Hi'
const messages = (count) => 'sequenceDiagram\n' + lines(count, () => 'a->>b: Hi')

/** What each guide says a diagram can hold, in the order of `limits`. */
const stated = {
  'docs/author-guide.md':
    /A flowchart can have (\d+) parts, (\d+) links and (\d+) groups, or (\d+), (\d+) and (\d+) with a story\. A sequence can have (\d+) participants and (\d+) messages\./,
  'docs/install.md':
    /A flowchart without a story can have (\d+) parts, (\d+) links and (\d+) groups\. With one it can have (\d+) parts, (\d+) links, (\d+) groups and 40 steps\. A sequence can have (\d+) participants, (\d+) messages/,
}
const limits = [
  ['parts in a still', parts],
  ['links in a still', links],
  ['groups in a still', groups],
  ['parts in a story', (count) => parts(count) + story],
  ['links in a story', (count) => links(count) + story],
  ['groups in a story', (count) => groups(count) + story],
  ['participants', participants],
  ['messages', messages],
]

/** Whether Relay turns a source down for its size. */
async function tooLarge(source) {
  const { diagnostics } = value(await prepareDocument(fenced(source), { plain: true }))
  const errors = diagnostics.filter(({ code }) => code.startsWith('E_')).map(({ code }) => code)
  assert.ok(errors.every((code) => code === 'E_LIMIT'), errors.join())
  return errors.length > 0
}

for (const [path, sentence] of Object.entries(stated))
  test('a diagram can hold what ' + path + ' says, and no more', async () => {
    const numbers = sentence.exec(read(path))?.slice(1).map(Number)
    assert.ok(numbers, 'the sentence with the limits')
    const found = []
    for (const [i, [name, source]] of limits.entries())
      found.push([name, await tooLarge(source(numbers[i])), await tooLarge(source(numbers[i] + 1))])
    assert.deepEqual(found, limits.map(([name]) => [name, false, true]))
  })

test('the branch the author guide says to take is the one that plays', async () => {
  const guide = read('docs/author-guide.md')
  const [, example] = /^```mermaid\n(sequenceDiagram[\s\S]*?)^```$/m.exec(guide)
  const taken = example.replace(/^( *)else Declined$/m, '$&\n$1  %%@take')
  assert.notEqual(taken, example)
  const outcomes = []
  for (const source of [example, taken]) {
    const { roots, diagnostics } = value(await prepareDocument(fenced(source)))
    assert.deepEqual(diagnostics, [])
    outcomes.push(roots[0].views[0].scene.transcript.at(-1).events)
  }
  assert.deepEqual(outcomes, [
    ['Card provider → Payments · Approved · Delivered', 'Payments → Checkout · Paid · Delivered', 'Payments — done'],
    ['Card provider → Payments · Declined · Delivered'],
  ])
})

let directory, site, browser
before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'relay-links-'))
  const guide = read('docs/large-systems.md')
  const [, script] = /^```js\n([\s\S]*?)^```$/m.exec(guide)
  await build({
    stdin: { contents: script, resolveDir: project },
    bundle: true,
    format: 'esm',
    target: 'es2023',
    outfile: join(directory, 'links.js'),
    logLevel: 'silent',
  })
  const { roots } = value(await prepareDocument(guide, { instanceId: 'guide' }))
  writeFileSync(
    join(directory, 'index.html'),
    `<!doctype html><meta charset="utf-8"><main>${roots[0].html}</main><script type="module" src="./links.js"></script>`,
  )
  site = await serve({ directory })
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  await site?.close()
  rmSync(directory, { recursive: true, force: true })
})

for (const [address, title] of [
  ['', 'Online shop'],
  ['?view=shop.work', 'Background work'],
  ['?view=shop.work.gone', 'Background work'],
])
  test(`the page in the large systems guide opens ${title} for “${address}”`, async () => {
    const page = await browser.newPage()
    await page.goto(site.url + address)
    await page.getByRole('navigation', { name: 'Diagram views' }).getByRole('heading', { name: title, exact: true }).waitFor()
    await page.close()
  })

test('only an ID from the author keeps the path of a part when a diagram is added above it', async () => {
  const [, example] = /^```mermaid\n(flowchart LR\n(?:(?!^```)[\s\S])*?mermaid orders\["Orders"\][\s\S]*?)^```$/m.exec(
    read('docs/large-systems.md'),
  )
  const unnamed = example.replace(/^ *%%@view .*\n/m, '')
  assert.notEqual(unnamed, example)
  const other = fenced('flowchart LR\n  till --> bank')
  const paths = async (markdown) => {
    const { roots } = value(await prepareDocument(markdown, { plain: true }))
    return [...roots.at(-1).html.matchAll(/"path":"([^"]+)"/g)].map(([, path]) => path)
  }
  assert.deepEqual(await paths(fenced(unnamed)), ['diagram', 'diagram.orders'])
  assert.deepEqual(await paths(other + '\nText.\n\n' + fenced(unnamed)), ['diagram-2', 'diagram-2.orders'])
  assert.deepEqual(await paths(other + '\nText.\n\n' + fenced(example)), ['shop', 'shop.orders'])
})
