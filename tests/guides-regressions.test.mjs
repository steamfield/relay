/** Promises in the docs that need no packed library, such as browser code and the extension's commands. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { documentedPolicy, serve } from './candidate/serve.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const fences = (path, info) =>
  [...read(path).matchAll(/^```([^`\n]*)\n([\s\S]*?)^```$/gm)].filter((m) => m[1] === info).map((m) => m[2])

for (const page of ['docs/publish.md', 'docs/reader.md'])
  test('the browser code in ' + page + ' bundles with its named imports and styles', async () => {
    const [contents] = fences(page, 'js')
    const { warnings, outputFiles } = await build({
      stdin: { contents, resolveDir: project },
      bundle: true,
      format: 'esm',
      target: 'es2023',
      outdir: 'public',
      write: false,
      logLevel: 'silent',
    })
    assert.deepEqual(warnings, [])
    assert.deepEqual(outputFiles.map(({ path }) => path.split('.').at(-1)).sort(), ['css', 'js'])
  })

test('the reader page draws a document under the content policy it asks for', async (t) => {
  mkdirSync(join(project, '.qa'), { recursive: true })
  // Inside the project, so that the bundler finds the library by its own name.
  const directory = mkdtempSync(join(project, '.qa/reader-page-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  writeFileSync(join(directory, 'reader.js'), fences('docs/reader.md', 'js')[0])
  const commands = fences('docs/reader.md', 'sh').join('').split('\n')
  const bundling = commands.filter((line) => line.includes('--outdir'))
  assert.equal(bundling.length, 2, 'the reader and its worker')
  for (const command of bundling) execFileSync('sh', ['-c', command], { cwd: directory, stdio: 'pipe' })
  writeFileSync(join(directory, 'public/index.html'), fences('docs/reader.md', 'html')[0])

  const [directive] = /connect-src 'self'/.exec(read('docs/reader.md'))
  const policy = documentedPolicy + '; ' + directive
  const site = await serve({ directory: join(directory, 'public'), policy })
  t.after(() => site.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }))
  const manual = '# Manual\n\n```mermaid\nflowchart LR\n  desk[Help desk] --> lab[Repair lab]\n```\n'
  await page.route('**/manual.md', (route) => route.fulfill({ body: manual, contentType: 'text/markdown' }))
  await page.goto(site.url)
  await page.locator('main svg:visible').getByText('Repair lab', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
})

test('the failed compile prints exactly the diagnostic shown below it', () => {
  const example = fences('docs/render.md', 'js run').find((source) => source.includes('apii'))
  const [documented] = fences('docs/render.md', 'text')
  const printed = execFileSync(process.execPath, ['--input-type=module', '-e', example], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.equal(printed, documented)
})

for (const page of ['author-guide.md', 'large-systems.md'])
  test(page + ' links only to what a reader of the command can open', () => {
    const links = [...read('docs/' + page).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
    const shipped = /^(https:\/\/|#|(author-guide|large-systems)\.md(#|$))/
    assert.deepEqual(links.filter((link) => !shipped.test(link)), [])
  })

test('the docs give the content policy the web server is tested with', () => {
  const policy = read('scripts/web/server.mjs').match(/"(default-src [^"]+)"/)[1]
  assert.deepEqual(fences('docs/limits.md', 'text'), [policy + '\n'])
})

test('the VS Code page names every extension command, its file and the installed extension', () => {
  const page = read('docs/vscode.md')
  const { contributes, publisher, name, version, engines } = JSON.parse(read('apps/vscode/package.json'))
  const commands = contributes.commands.map(({ category, title }) => `**${category}: ${title}**`)
  assert.deepEqual(commands.filter((command) => !page.includes(command)), [])
  assert.ok(page.includes(`](vscode:extension/${publisher}.${name})`))
  assert.ok(page.includes(`--install-extension ${publisher}.${name}`))
  assert.ok(page.includes(`/releases/download/v${version}/${name}-${version}.vsix`))
  assert.ok(page.includes(`VS Code desktop ${engines.vscode.slice(1)} or newer`))
  assert.ok(page.includes(`--uninstall-extension ${publisher}.${name}`))
})
