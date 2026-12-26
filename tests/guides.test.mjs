/** Runs what the docs tell a reader to run, in a project that installed the packed library. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium, firefox, webkit } from 'playwright-core'
import { decodeLink } from '@steamfield/relay/link'
import { prepareDocument } from '@steamfield/relay/publish'
import { docsPages } from '../apps/landing/src/docs/pages.ts'
import { value } from './fixtures.mjs'
import { pack } from './packed.mjs'
import { serve } from './candidate/serve.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const guide = read('docs/author-guide.md')
const publish = read('docs/publish.md')
/** Every published page, in reading order. */
const pages = docsPages.map(({ file }) => ({ file, markdown: read(file) }))
/** A fence ends at a line with as many backticks as it starts with, so one can show another. */
const fence = /^(`{3,})([^`\n]*)\n([\s\S]*?)^\1$/gm
const fences = (markdown, info) => [...markdown.matchAll(fence)].filter((m) => info.test(m[2])).map((m) => m[3])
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

test('the publishing page loads the players before it mounts', () => {
  const scripts = fences(publish, /^js$/).filter((text) => /mountArticle\(/.test(text))
  assert.ok(scripts.length)
  assert.match(scripts[0], /await loadPlayers\([\s\S]*mountArticle\(/)
})

test('the author guide is short enough for one page', () => {
  const words = guide.split(/\s+/).length
  assert.ok(words <= 2400, `${words} words`)
})

test('the docs name only diagnostics that Relay can report', () => {
  const source = readdirSync(join(project, 'src'), { recursive: true })
    .filter((file) => /\.(ts|mjs)$/.test(file))
    .map((file) => read('src/' + file))
    .join('\n')
  const named = pages.flatMap(({ markdown }) => markdown.match(/\b[EW]_[A-Z]+\b/g) ?? [])
  assert.ok(named.length > 0)
  assert.deepEqual([...new Set(named)].filter((code) => !source.includes(`'${code}'`)), [])
})

for (const { file, markdown } of pages.filter(({ markdown }) => fences(markdown, /^js run$/).length))
  test('every runnable example in ' + file + ' works with the packed library, in order', () => {
    for (const example of fences(markdown, /^js run$/)) {
      writeFileSync(join(consumer, 'example.mjs'), example)
      execFileSync(process.execPath, ['example.mjs'], { cwd: consumer, stdio: 'pipe' })
    }
  })

const prefix = 'npx -y @steamfield/relay '
const relayLine = /^(?:npx .*@steamfield\/relay |relay )/m
const offline = { ...process.env, npm_config_offline: 'true' }

/** Start the packed binary directly so stopping it leaves no npx child behind. */
async function previewAddress(command, folder) {
  const args = command.slice(prefix.length).split(' ')
  assert.ok(args.includes('--no-open'), command)
  const child = spawn(process.execPath, [join(consumer, 'node_modules/@steamfield/relay/dist/cli/relay.js'), ...args],
    { cwd: folder, timeout: 30_000 })
  const closed = once(child, 'close')
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      assert.match(line, /^http:\/\/127\.0\.0\.1:\d+\/#preview\/[\w-]+$/)
      return line.replace(/:\d+\/#preview\/[\w-]+$/, ':4321/#preview/EXAMPLE-TOKEN\n')
    }
    assert.fail(command + ' printed no address')
  } finally {
    child.kill('SIGINT')
    await closed
  }
}

/** Saves the files a page shows and runs its commands in order, each paired with the output the page shows. */
async function runCommands(markdown, folder) {
  const env = {
    ...offline,
    // The host's browser script finds Playwright through this, as the packed library doesn't bring it.
    NODE_PATH: join(project, 'node_modules'),
    CHROME_PATH: join(project, 'scripts/host-chrome.sh'),
  }
  const blocks = [...markdown.matchAll(fence)]
  const ran = []
  for (const [i, { index, 2: info, 3: text }] of blocks.entries()) {
    if (info === 'markdown') {
      const name = markdown.slice(0, index).match(/`[\w-]+\.md`/g).at(-1).slice(1, -1)
      writeFileSync(join(folder, name), text)
    }
    if (info !== 'sh') continue
    for (let command of text.trim().split('\n')) {
      if (!relayLine.test(command)) continue
      assert.ok(command.startsWith(prefix), command)
      const next = blocks[i + 1]
      const shown = next?.[2] === 'text' ? next[3] : undefined
      // `open` prints what `link` does and then starts a browser, which a test shouldn't.
      if (command.startsWith(prefix + 'open ')) command = command.replace(' open ', ' link ')
      if (command.startsWith(prefix + 'preview ')) {
        ran.push({ command, printed: await previewAddress(command, folder), shown })
        continue
      }
      const { stdout, stderr, status } = spawnSync('sh', ['-c', command], { cwd: folder, env, encoding: 'utf8' })
      assert.equal(status, command === prefix + 'check late.md' ? 1 : 0, command + '\n' + stderr)
      ran.push({ command, printed: (stdout + stderr).replaceAll(folder, '/Users/you/shop'), shown })
    }
  }
  return ran
}

/** What a link opens, since its compressed bytes can differ between computers. Other text stays as it is. */
async function opened(text) {
  const [address, fragment] = text.trim().split('#')
  return fragment ? [address, value(await decodeLink(fragment))] : text
}

for (const { file, markdown } of [...pages, { file: 'README.md', markdown: read('README.md') }]) {
  if (!fences(markdown, /^sh$/).some((text) => relayLine.test(text))) continue
  test('every command in ' + file + ' prints what the page shows', async () => {
    const folder = join(realpathSync(consumer), file.split('/').at(-1))
    mkdirSync(folder)
    const ran = await runCommands(markdown, folder)
    assert.equal(ran.length, markdown.split('\n').filter((line) => line.startsWith(prefix)).length)
    for (const { command, printed, shown } of ran) {
      if (command.startsWith(prefix + 'guide')) {
        assert.ok(printed.includes(command.endsWith(' systems') ? read('docs/large-systems.md') : guide), command)
      } else if (command.startsWith(prefix + 'link ') && !shown) {
        assert.ok(printed.startsWith('https://relay.steamfield.io/playground/#'), command)
      } else if (printed.startsWith('https://relay.steamfield.io/playground/#')) {
        assert.deepEqual(await opened(printed), await opened(shown), command)
      } else assert.equal(printed, shown, command)
    }
  })
}

for (const settings of fences(read('docs/agents.md'), /^json$/)) {
  const { command, args } = JSON.parse(settings).mcpServers.relay
  test('the ' + command + ' MCP settings start a server with the tools the agents page lists', () => {
    const page = read('docs/agents.md')
    const requests = [
      {
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'docs', version: '1' } },
      },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
    ]
    // Resolve npx against the packed install. The absolute node path works from any folder.
    const { stdout, status, stderr } = spawnSync(
      command,
      args.map((arg) => arg.replace('/path/to/your/project', consumer)),
      {
        cwd: command === 'npx' ? consumer : tmpdir(),
        env: offline,
        input: requests.map((request) => JSON.stringify({ jsonrpc: '2.0', ...request }) + '\n').join(''),
        encoding: 'utf8',
        timeout: 30_000,
      },
    )
    assert.equal(status, 0, stderr)
    const { result } = stdout.trim().split('\n').map((line) => JSON.parse(line)).find(({ id }) => id === 2)
    const listed = [...page.matchAll(/^\| `(\w+)` \|/gm)].map(([, tool]) => tool)
    assert.deepEqual(result.tools.map(({ name }) => name), listed)
  })
}

test('the pages built from the publishing page show the story without scripts and play with them', async (context) => {
  for (const example of fences(publish, /^js run$/)) {
    writeFileSync(join(consumer, 'page.mjs'), example)
    execFileSync(process.execPath, ['page.mjs'], { cwd: consumer, stdio: 'pipe' })
  }
  const scripts = fences(publish, /^js$/)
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
  for (const engine of [chromium, firefox, webkit])
    for (const name of ['orders.html', 'checkout.html'])
      await context.test(`${name} in ${engine.name()}`, (page) => playsAndStays(page, engine, site.url + name))
})

/** A page shows its drawing and steps without scripts, plays, and gives up and gets back its player. */
async function playsAndStays(context, engine, address) {
  const browser = await engine.launch()
  context.after(() => browser.close())
  const still = await browser.newPage({ javaScriptEnabled: false })
  await still.goto(address)
  assert.ok(await still.locator('figure svg').first().isVisible(), 'drawing')
  assert.ok(await still.getByText('Checkout submits the order').first().isVisible(), 'written step')
  const live = await browser.newPage()
  const errors = []
  live.on('pageerror', (error) => errors.push(error.message))
  await live.goto(address)
  await live.getByRole('button', { name: 'Play from start' }).click()
  await live.getByRole('button', { name: 'Pause' }).waitFor()
  await live.evaluate(() => playback.remove())
  assert.equal(await live.locator('.relay-controls').count(), 0, 'without a player')
  assert.ok(await live.getByText('Checkout submits the order').first().isVisible(), 'text without a player')
  await live.evaluate(() => playback.add())
  assert.equal(await live.locator('.relay-controls').count(), 1, 'with one player again')
  await live.getByRole('button', { name: 'Play from start' }).click()
  await live.getByRole('button', { name: 'Pause' }).waitFor()
  assert.deepEqual(errors, [])
}

test('the docs import only what the package exports', () => {
  const { exports } = JSON.parse(read('package.json'))
  const entry = /@steamfield\/relay\/[a-z][a-z.-]*(?=['"`\s])/g
  const named = pages.flatMap(({ markdown }) => markdown.match(entry) ?? [])
  assert.ok(named.includes('@steamfield/relay/reader-worker'), 'the shell example is checked too')
  assert.deepEqual(named.filter((path) => !exports[path.replace('@steamfield/relay', '.')]), [])
})
