/**
 * Uses the packed library the way a maintainer would: installed offline into an empty project,
 * imported in Node, type-checked, bundled for a browser and read with scripts turned off.
 */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { openCandidate } from '../../scripts/candidate/open.mjs'
import { installLibrary } from './install.mjs'
import { serve } from './serve.mjs'

/** Every public entry with the values it exports. A `file` entry is one Node resolves but cannot run. */
const entries = {
  '.': ['compile', 'frameAt', 'outcome', 'prepare', 'renderFigure', 'renderSvg'],
  './source': ['parse', 'spelledPath', 'toView'],
  './story': ['frameAt', 'outcome'],
  './layout': ['layout'],
  './link': ['LONG_LINK', 'decodeLink', 'destinationOf', 'diagramsOf', 'encodeLink', 'fenceInLink', 'isLink'],
  './markdown': ['compileDocument', 'editBlock', 'editToken', 'skippedIn', 'tokenAt'],
  './author': ['addInside', 'checkMarkdown', 'chooseView', 'completionsAt', 'describe', 'drawView', 'explainAt', 'extractParts', 'partAt', 'partsNamed', 'relabelPart', 'renamePart', 'renderSheet', 'skippedLine', 'summarize'],
  './payload': ['decodeIndex', 'decodeScene', 'encodeIndex', 'encodeScene', 'validateScene'],
  './render': ['renderFigure', 'renderSvg'],
  './figure.css': 'file',
  './tailwind.css': 'file',
  './fonts/bitter.css': 'file',
  './fonts/rubik.css': 'file',
  './player': ['loadPlayers', 'mount'],
  './explorer': ['loadPlayers', 'mountExplorer'],
  './publish': ['prepareDocument', 'remarkRelay', 'validateDocument'],
  './validate': ['validateDocument'],
  './interactive.css': 'file',
  './reader': ['mountReader', 'renderMarkdown'],
  './bootstrap': ['enhance', 'loadPlayers', 'mountArticle'],
  './reader.css': 'file',
  './reader-worker': 'file',
}

const importProgram = `
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const outcomes = {}
for (const [entry, expected] of Object.entries(JSON.parse(process.argv[2]))) {
  const specifier = '@steamfield/relay' + entry.slice(1)
  try {
    if (expected === 'file') outcomes[entry] = existsSync(fileURLToPath(import.meta.resolve(specifier))) ? 'file' : 'missing'
    else outcomes[entry] = Object.keys(await import(specifier)).sort()
  } catch (error) {
    outcomes[entry] = error.code + ': ' + error.message
  }
}
const browserGlobals = ['window', 'document', 'HTMLElement'].filter((name) => name in globalThis)
console.log(JSON.stringify({ outcomes, browserGlobals }))
`

const typedConsumer = `
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import '@steamfield/relay/reader-worker'
import { compile, type Diagnostic, type Diagram, type Look, type OwnTheme, type Result, type Theme, type ThemeName } from '@steamfield/relay'
import { parse, spelledPath, type ParsedView } from '@steamfield/relay/source'
import { frameAt, type Frame } from '@steamfield/relay/story'
import { layout } from '@steamfield/relay/layout'
import { decodeLink } from '@steamfield/relay/link'
import { compileDocument, type Document } from '@steamfield/relay/markdown'
import { checkMarkdown, partAt, renamePart, renderSheet, type PartName, type Edited, type Sheet, type Summary } from '@steamfield/relay/author'
import { encodeScene, type ViewIndex } from '@steamfield/relay/payload'
import { renderSvg, type SvgOptions } from '@steamfield/relay/render'
import { mount, type Controller } from '@steamfield/relay/player'
import { mountExplorer, type Explorer } from '@steamfield/relay/explorer'
import { prepareDocument, remarkRelay, type Publication } from '@steamfield/relay/publish'
import { validateDocument, type ValidationReport } from '@steamfield/relay/validate'
import { mountReader, type Reader } from '@steamfield/relay/reader'
import { mountArticle, type Mounted } from '@steamfield/relay/bootstrap'

const options: SvgOptions = { mode: 'dark', layout: 'compact', theme: 'press' }
export const theme: ThemeName = 'press'
export const ownTheme: OwnTheme = { from: theme, corners: 'small', colors: { light: { store: '#ffd6a5' } } }
export const anyTheme: Theme[] = [theme, ownTheme]
export const corners: Look['corners'] = 'square'
export async function useDiagram(source: string): Promise<string> {
  const diagram: Result<Diagram> = await compile(source)
  if (!diagram.ok) {
    const first: Diagnostic | undefined = diagram.diagnostics[0]
    return first?.message ?? ''
  }
  const frame: Result<Frame> = frameAt(diagram.value, 0)
  const encoded: Result<string> = encodeScene(diagram.value)
  const svg = renderSvg(diagram.value, options)
  await layout(diagram.value, 400)
  return svg.ok && frame.ok && encoded.ok ? svg.value : ''
}
export const parsed: Result<ParsedView> = parse('flowchart LR')
export const written: string = spelledPath('shop.api')
export const document: Result<Document> = compileDocument('text', { host: 'remark' })
export const publication: Promise<Result<Publication>> = prepareDocument('text', { instanceId: 'typed' })
export const report: Result<ValidationReport> = validateDocument('text')
export const summary: Promise<Result<Summary>> = checkMarkdown('text')
export const sheet = ({ roots }: Publication): Result<Sheet> => renderSheet(roots, { layout: 'compact', column: 640 })
export const part = (source: Document): PartName | undefined => partAt(source, 0)
export const renamed = (source: Document, name: PartName): Result<Edited> => renamePart(source, name, 'next')
export const plugin = remarkRelay
export const scope = (index: ViewIndex): string => index.scope
export const player = (element: HTMLElement): Result<Controller> => mount(element, { loop: true })
export const explorer = (element: HTMLElement): Result<Explorer> => mountExplorer(element)
export const reader = (element: HTMLElement): Result<Reader> => mountReader(element)
export const article = (element: HTMLElement): Result<Mounted> => mountArticle(element)
// Declarations that fell back to any would accept every line above.
type IsAny<T> = 0 extends 1 & T ? true : false
type AllTyped = true extends IsAny<Diagram> | IsAny<SvgOptions['mode']> | IsAny<ThemeName> | IsAny<OwnTheme> | IsAny<Theme> | IsAny<Look> | IsAny<Controller> | IsAny<Sheet> | IsAny<Edited> ? never : true
export const allTyped: AllTyped = true
`

const pageProgram = `
import { mkdirSync, writeFileSync } from 'node:fs'
import { compile, renderFigure } from '@steamfield/relay'
import { renderMarkdown } from '@steamfield/relay/reader'
const valueOf = (result) => {
  if (!result.ok) throw new Error(result.diagnostics[0].message)
  return result.value
}
const shop = \`flowchart LR
  app[Checkout] --> api[Orders API]
%%@relay 1
%%@view shop "Shop"
%%@step submit "Checkout submits the order"
%%@send app -> api
%%@step confirm "The API confirms the order"
%%@send api -> app\`
const orders = \`flowchart LR
  intake[Intake] --> writer[Order writer]
%%@relay 1
%%@view shop.api\`
const fence = (source) => '~~~mermaid\\n' + source + '\\n~~~\\n'
const markdown = '# Orders\\n\\n' + fence(shop) + '\\n' + fence(orders) + '\\nAfter the diagram.\\n'
const page = (body) => '<!doctype html><html lang="en"><meta charset="utf-8"><title>Consumer</title>' +
  '<link rel="stylesheet" href="./page.css"><main>' + body + '</main><script type="module" src="./page.js"></script></html>'
mkdirSync('public', { recursive: true })
writeFileSync('public/figure.html', page(valueOf(renderFigure(valueOf(await compile(shop)), { instanceId: 'figure' }))))
const article = valueOf(await renderMarkdown(markdown, { instanceId: 'article' }))
if (!article.report.valid) throw new Error(article.report.diagnostics[0].message)
writeFileSync('public/article.html', page(article.html))
writeFileSync('public/reader.html', page(''))
`

const browserEntry = `
import '@steamfield/relay/figure.css'
import '@steamfield/relay/interactive.css'
import '@steamfield/relay/reader.css'
import { mount } from '@steamfield/relay/player'
import { mountExplorer } from '@steamfield/relay/explorer'
import { mountArticle } from '@steamfield/relay/bootstrap'
import { mountReader } from '@steamfield/relay/reader'
const worker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
window.relay = { mount, mountExplorer, mountArticle, mountReader, worker }
`

const root = resolve(import.meta.dirname, '../..')
let candidate, installed, site, browser

before(async () => {
  candidate = await openCandidate(process.env.RELAY_CANDIDATE ?? '.qa/candidate')
  installed = installLibrary(candidate.library)
  buildPages(installed.project)
  site = await serve({ directory: join(installed.project, 'public') })
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
  await site?.close()
  installed?.close()
  await candidate?.close()
})

function runInProject(project, name, source, ...args) {
  writeFileSync(join(project, name), source)
  return execFileSync(process.execPath, [name, ...args], { cwd: project, encoding: 'utf8' })
}

const importEntries = (project) =>
  JSON.parse(runInProject(project, 'import-entries.mjs', importProgram, JSON.stringify(entries)))

/** Follows the install guide's bundling commands, with esbuild from the consumer's own project. */
function buildPages(project) {
  runInProject(project, 'build-pages.mjs', pageProgram)
  writeFileSync(join(project, 'page.js'), browserEntry)
  const bundle = (...args) =>
    execFileSync(
      join(project, 'node_modules/.bin/esbuild'),
      [...args, '--bundle', '--splitting', '--format=esm', '--target=es2023', '--outdir=public', '--log-level=error'],
      { cwd: project, stdio: 'pipe' },
    )
  bundle('page.js')
  bundle('worker=@steamfield/relay/reader-worker', '--conditions=worker', '--chunk-names=worker-[name]-[hash]')
}

/** Installs a copy of the archive after `damage` has edited its unpacked `package` directory. */
function installDamaged(t, damage) {
  const directory = mkdtempSync(join(tmpdir(), 'relay-damaged-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  execFileSync('tar', ['-xzf', candidate.library, '-C', directory])
  damage(join(directory, 'package'))
  const archive = join(directory, 'damaged.tgz')
  execFileSync('tar', ['-czf', archive, '-C', directory, 'package'])
  const copy = installLibrary(archive)
  t.after(copy.close)
  return copy.project
}

/** Counts animation frames that are requested but have not run, so a leaked playback loop is visible. */
function trackFrames() {
  const pending = new Set()
  const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = window
  window.requestAnimationFrame = (callback) => {
    const id = request((time) => {
      pending.delete(id)
      callback(time)
    })
    pending.add(id)
    return id
  }
  window.cancelAnimationFrame = (id) => {
    pending.delete(id)
    cancel(id)
  }
  window.pendingFrames = () => pending.size
}

async function openPage(t, name, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1120, height: 900 }, ...options })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(10_000)
  await page.addInitScript(trackFrames)
  await page.goto(site.url + name)
  return page
}

test('the archive declares exactly the documented entries and each one loads in Node', () => {
  const { exports } = JSON.parse(
    readFileSync(join(installed.project, 'node_modules/@steamfield/relay/package.json'), 'utf8'),
  )
  assert.deepEqual(Object.keys(exports).sort(), Object.keys(entries).sort())
  assert.deepEqual(importEntries(installed.project), { outcomes: entries, browserGlobals: [] })
})

test('an archive missing an export fails for that entry only', (t) => {
  const project = installDamaged(t, (directory) => {
    const file = join(directory, 'package.json')
    const manifest = JSON.parse(readFileSync(file, 'utf8'))
    delete manifest.exports['./story']
    writeFileSync(file, JSON.stringify(manifest))
  })
  const { './story': story, ...others } = importEntries(project).outcomes
  assert.match(story, /^ERR_PACKAGE_PATH_NOT_EXPORTED: .*'\.\/story'/)
  const { './story': _, ...expected } = entries
  assert.deepEqual(others, expected)
})

test('an archive importing a file that exists only in the source tree fails to load', (t) => {
  const project = installDamaged(t, (directory) =>
    appendFileSync(join(directory, 'dist/publish/validation.js'), "\nimport '../../src/publish/validation.ts'\n"),
  )
  assert.match(importEntries(project).outcomes['./validate'], /^ERR_MODULE_NOT_FOUND: .*src\/publish\/validation\.ts/)
})

for (const [resolution, module] of [
  ['nodenext', 'nodenext'],
  ['bundler', 'esnext'],
])
  test(`every export type-checks in strict mode with ${resolution} resolution`, () => {
    writeFileSync(join(installed.project, 'consumer.ts'), typedConsumer)
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [
        join(root, 'node_modules/typescript/bin/tsc'),
        '--strict', '--noEmit', '--target', 'es2023', '--lib', 'es2023,dom,dom.iterable',
        '--module', module, '--moduleResolution', resolution, 'consumer.ts',
      ],
      { cwd: installed.project, encoding: 'utf8' },
    )
    assert.deepEqual({ status, stdout, stderr }, { status: 0, stdout: '', stderr: '' })
  })

test('the bundled player leaves one set of controls and no running animation after a remount', async (t) => {
  const page = await openPage(t, 'figure.html')
  await page.evaluate(() => {
    window.figure = document.querySelector('figure')
    window.published = figure.outerHTML
    window.player = relay.mount(figure).value
    player.play()
  })
  await page.waitForFunction(() => player.snapshot().time > 0)
  const [whilePlaying, afterRemoval, afterRemount] = await page.evaluate(() => {
    const playing = pendingFrames()
    player.destroy()
    const removed = { restored: figure.outerHTML === published, frames: pendingFrames() }
    const remounted = { ok: relay.mount(figure).ok, frames: pendingFrames() }
    return [playing, removed, remounted]
  })
  assert.ok(whilePlaying > 0, 'playback must schedule frames for the next checks to mean anything')
  assert.deepEqual(afterRemoval, { restored: true, frames: 0 })
  assert.deepEqual(afterRemount, { ok: true, frames: 0 })
  assert.equal(await page.getByRole('group', { name: 'Playback' }).count(), 1)
  assert.equal(await page.getByRole('button', { name: 'Play from start' }).count(), 1)
})

test('the bundled explorer opens the nested view and returns to static figures when removed', async (t) => {
  const page = await openPage(t, 'article.html')
  await page.evaluate(() => {
    window.section = document.querySelector('[data-relay-root]')
    window.published = section.outerHTML
    window.explorer = relay.mountExplorer(section).value
  })
  await page.locator('.relay-map:visible').getByRole('button', { name: 'Explore Orders API', exact: true }).click()
  await page.waitForFunction(() => explorer.current() === 'shop.api')
  await page.evaluate(() => explorer.destroy())
  assert.equal(await page.evaluate(() => section.outerHTML === published), true)
})

test('the bundled bootstrap starts a published article and plays its first step', async (t) => {
  const page = await openPage(t, 'article.html')
  assert.equal(await page.evaluate(() => relay.mountArticle(document.querySelector('main')).ok), true)
  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  await page.getByText('Paused · Step 1 of 2', { exact: true }).waitFor()
})

test('the bundled reader compiles Markdown in the packaged worker', async (t) => {
  const page = await openPage(t, 'reader.html')
  const outcome = await page.evaluate(async () => {
    const { worker } = relay
    const reader = relay.mountReader(document.querySelector('main'), { worker, plain: true }).value
    const loaded = await reader.update('# Fresh\n\n~~~mermaid\nflowchart LR\n  radio[Radio] --> speaker[Speaker]\n~~~')
    return loaded.ok || loaded.diagnostics
  })
  assert.equal(outcome, true)
  await page.getByRole('heading', { name: 'Fresh', exact: true }).waitFor()
  await page.locator('.relay-map svg:visible').getByText('Speaker', { exact: true }).waitFor()
})

test('a published article is complete with scripts disabled', async (t) => {
  const page = await openPage(t, 'article.html', { javaScriptEnabled: false })
  await page.getByRole('heading', { name: 'Orders', exact: true }).waitFor()
  const maps = page.locator('.relay-map svg:visible')
  assert.equal(await maps.count(), 2)
  for (const [index, label] of ['Orders API', 'Order writer'].entries())
    assert.equal(await maps.nth(index).getByText(label, { exact: true }).isVisible(), true, label)
  const text = await page.locator('main').innerText()
  for (const written of ['Checkout submits the order', 'The API confirms the order', 'After the diagram.'])
    assert.ok(text.includes(written), written)
  assert.equal(await page.getByRole('button').count(), 0)
})

test('npm refuses the library on a Node version below its engines range', (t) => {
  // npm reads process.version, so a preload stands in for an older Node that is not installed here.
  // Version 23 satisfies every dependency, which leaves the library's own range as the only reason.
  const directory = mkdtempSync(join(tmpdir(), 'relay-old-node-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const preload = join(directory, 'node23.cjs')
  writeFileSync(preload, "Object.defineProperty(process, 'version', { value: 'v23.11.0' })\n")
  const install = (environment) =>
    spawnSync('npm', ['install', '--no-save', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--engine-strict', candidate.library], {
      cwd: installed.project,
      encoding: 'utf8',
      env: { ...process.env, ...environment },
    })
  const supported = install({})
  assert.equal(supported.status, 0, supported.stderr)
  const refused = install({ NODE_OPTIONS: `--require=${preload}` })
  assert.notEqual(refused.status, 0)
  assert.match(refused.stderr, /EBADENGINE[\s\S]*@steamfield\/relay@0\.2\.0[\s\S]*"node":">=24"[\s\S]*"node":"v23\.11\.0"/)
})
