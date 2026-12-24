import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { prepareDocument } from '@steamfield/relay/publish'
import { value } from './fixtures.mjs'
import { pack } from './packed.mjs'
import { serve } from './candidate/serve.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const guide = read('docs/author-guide.md')
const install = read('docs/install.md')
const fences = (markdown, info) =>
  [...markdown.matchAll(/^```([^\n]*)\n([\s\S]*?)^```$/gm)].filter((m) => info.test(m[1])).map((m) => m[2])
const diagrams = fences(guide, /^mermaid$/)

let consumer
before(() => {
  consumer = mkdtempSync(join(tmpdir(), 'relay-guide-'))
  const archive = pack(consumer)
  for (const file of ['package.json', 'package-lock.json']) copyFileSync(join(project, 'apps/site', file), join(consumer, file))
  const options = { cwd: consumer, stdio: 'pipe' }
  const quiet = ['--prefer-offline', '--ignore-scripts', '--no-audit', '--no-fund']
  execFileSync('npm', ['ci', ...quiet], options)
  execFileSync('npm', ['install', '--no-save', ...quiet, archive], options)
})
after(() => consumer && rmSync(consumer, { recursive: true, force: true }))

test('the large systems guide draws one shared part in two views without a warning, and names real editor features', async () => {
  const systems = read('docs/large-systems.md')
  const { roots, diagnostics } = value(await prepareDocument(systems, { strict: true }))
  assert.deepEqual(diagnostics, [])
  const [, inner] = roots[0].views.map((view) => view.scene)
  assert.deepEqual(inner.nodes.filter((node) => node.outside).map((node) => node.id), ['orders', 'stripe'])
  const { commands, configuration } = JSON.parse(read('apps/vscode/package.json')).contributes
  const offered = [...commands.map(({ category, title }) => category + ': ' + title), ...Object.keys(configuration.properties)]
  const named = [...systems.matchAll(/\*\*(Relay: .+?)\*\*|`(relay\.\w+)`/g)].map(([, command, setting]) => command ?? setting)
  assert.ok(named.length >= 2, 'the guide names a command and a setting')
  assert.deepEqual(named.filter((name) => !offered.includes(name)), [])
})

test('the author guide starts from a plain graph and shows each story feature', () => {
  assert.doesNotMatch(diagrams[0], /%%@/)
  const stories = diagrams.slice(1).join('\n')
  for (const [feature, pattern] of [
    ['a step', /^\s*%%@step /m],
    ['a wait', /^\s*%%@state \w+ waiting/m],
    ['a refused attempt', /^\s*%%@send .* blocked$/m],
    ['ownership', /^\s*%%@owner \w+ \w+$/m],
    ['a release', /^\s*%%@owner \w+ -$/m],
    ['a poster', /^\s*%%@poster /m],
    ['a nested view', /^\s*%%@view \w+\.\w+/m],
  ])
    assert.match(stories, pattern, feature)
  // A reply travels against an arrow that the graph declares only once.
  const replies = diagrams.filter((source) => {
    const arrows = new Set([...source.matchAll(/(\w+)(?:[[({][^\n]*?[\])}])? -->(?:\|[^|]*\|)? (?=(\w+))/g)].map((m) => m[1] + '>' + m[2]))
    return [...source.matchAll(/%%@send (\w+) -> (\w+)/g)].some(([, from, to]) => !arrows.has(from + '>' + to) && arrows.has(to + '>' + from))
  })
  assert.ok(replies.length, 'a sender-first reply')
})

test('the author guide teaches a sequence that plays, and a color with its legend', () => {
  const sequences = diagrams.filter((source) => source.startsWith('sequenceDiagram')).join('\n')
  for (const [feature, pattern] of [
    ['a named participant', /^\s*participant \w+ as \w/m],
    ['a step', /^\s*%%@step /m],
    ['a wait that says what for', /^\s*%%@state \w+ waiting "For /m],
    ['a branch', /^\s*alt [\s\S]*^\s*else /m],
  ])
    assert.match(sequences, pattern, feature)
  assert.match(guide, /%%@take/, 'choosing a branch')
  const colored = diagrams.filter((source) => /^\s*classDef /m.test(source))
  assert.ok(colored.some((source) => /^\s*%%@legend /m.test(source)), 'a class with a legend')
})

test('the public pages name the same diagram types', () => {
  const pages = ['README.md', 'docs/author-guide.md', 'Product.md', 'apps/landing/src/sections/start/Start.astro']
  for (const page of pages) {
    assert.match(read(page), /flowchart/i, page)
    assert.match(read(page), /sequence/i, page)
    assert.doesNotMatch(read(page), /only (?:draws |supports )?flowcharts|flowcharts only/i, page)
  }
})

test('the install guide loads the players before it mounts', () => {
  const scripts = fences(install, /^js$/).filter((text) => /mountArticle\(/.test(text))
  assert.ok(scripts.length)
  assert.match(scripts[0], /await loadPlayers\([\s\S]*mountArticle\(/)
})

test('the author guide does not give away the pilot authoring task', () => {
  for (const source of diagrams.filter((text) => /Checkout/.test(text) && /Orders API/.test(text)))
    assert.doesNotMatch(source, /%%@state \w+ waiting|retr/i)
})

test('the author guide is short enough for one page', () => {
  const words = guide.split(/\s+/).length
  assert.ok(words <= 2400, `${words} words`)
})

test('both guides name only diagnostics that Relay can report', () => {
  const source = readdirSync(join(project, 'src'), { recursive: true })
    .filter((file) => /\.(ts|mjs)$/.test(file))
    .map((file) => read('src/' + file))
    .join('\n')
  const codes = [...new Set((guide + install).match(/\bE_[A-Z]+\b/g) ?? [])]
  assert.ok(codes.length > 0)
  assert.deepEqual(codes.filter((code) => !source.includes(`'${code}'`)), [])
})

test('every runnable install example works with the packed library, in order', () => {
  const examples = fences(install, /^js run$/)
  assert.ok(examples.length >= 3, 'expected rendering, publishing and a failed compile')
  for (const [index, example] of examples.entries()) {
    const file = join(consumer, `example-${index + 1}.mjs`)
    writeFileSync(file, example)
    execFileSync(process.execPath, [file], { cwd: consumer, stdio: 'pipe' })
  }
})

test('the pages built from the install guide show the story without scripts and play with them', async (context) => {
  for (const example of fences(install, /^js run$/).filter((text) => text.includes('public/'))) {
    writeFileSync(join(consumer, 'page.mjs'), example)
    execFileSync(process.execPath, ['page.mjs'], { cwd: consumer, stdio: 'pipe' })
  }
  const scripts = fences(install, /^js$/).filter((text) => text.includes('mountArticle'))
  assert.equal(scripts.length, 2, 'starting playback, then removing and adding it')
  writeFileSync(join(consumer, 'figures.js'), scripts.join('\n'))
  await build({
    entryPoints: [join(consumer, 'figures.js')],
    bundle: true,
    format: 'esm',
    target: 'es2023',
    outdir: join(consumer, 'public'),
    logLevel: 'silent',
  })
  const site = await serve({ directory: join(consumer, 'public') })
  context.after(() => site.close())
  const browser = await chromium.launch()
  context.after(() => browser.close())
  for (const name of ['orders.html', 'checkout.html']) {
    const still = await browser.newPage({ javaScriptEnabled: false })
    await still.goto(site.url + name)
    assert.ok(await still.locator('figure svg').first().isVisible(), `${name} drawing`)
    assert.ok(await still.getByText('Checkout submits the order').first().isVisible(), `${name} written step`)
    const live = await browser.newPage()
    const errors = []
    live.on('pageerror', (error) => errors.push(error.message))
    await live.goto(site.url + name)
    await live.getByRole('button', { name: 'Play from start' }).click()
    await live.getByRole('button', { name: 'Pause' }).waitFor()
    await live.evaluate(() => playback.remove())
    assert.equal(await live.locator('.relay-controls').count(), 0, `${name} without a player`)
    assert.ok(await live.getByText('Checkout submits the order').first().isVisible(), `${name} text without a player`)
    await live.evaluate(() => playback.add())
    assert.equal(await live.locator('.relay-controls').count(), 1, `${name} with one player again`)
    await live.getByRole('button', { name: 'Play from start' }).click()
    await live.getByRole('button', { name: 'Pause' }).waitFor()
    assert.deepEqual(errors, [], name)
  }
})

test('install examples import only what the package exports', () => {
  const { exports } = JSON.parse(read('package.json'))
  const imports = fences(install, /^(js|ts|html|css|sh)\b/).flatMap((text) => text.match(/@steamfield\/relay\/[a-z][a-z.-]*(?=['"\s])/g) ?? [])
  assert.ok(imports.includes('@steamfield/relay/reader-worker'), 'the shell example is checked too')
  assert.deepEqual(imports.filter((path) => !exports[path.replace('@steamfield/relay', '.')]), [])
})

test('the install guide stands alone with the candidate files', () => {
  for (const file of ['steamfield-relay-0.1.0.tgz', 'relay-web.zip', 'relay-example-site.zip', 'relay-diagrams-0.1.0.vsix'])
    assert.ok(install.includes(file), file)
  const links = [...install.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
  assert.deepEqual(links.filter((link) => !/^(https:\/\/|#|AUTHOR-GUIDE\.md$)/.test(link)), [])
  const { contributes } = JSON.parse(read('apps/vscode/package.json'))
  assert.ok(contributes.commands.some(({ title }) => install.includes(title)), 'names an extension command')
})
