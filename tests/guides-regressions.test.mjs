/** Guide promises that `guides.test.mjs` does not check: browser examples, printed output and links. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'

const project = resolve(import.meta.dirname, '..')
const read = (path) => readFileSync(join(project, path), 'utf8')
const guide = read('docs/author-guide.md')
const install = read('docs/install.md')
const fences = (markdown, info) =>
  [...markdown.matchAll(/^```([^\n]*)\n([\s\S]*?)^```$/gm)].filter((m) => m[1] === info).map((m) => m[2])

// An example without imports continues the one before it. `guides.test.mjs` runs that one in a browser.
const browserExamples = fences(install, 'js').filter((source) => source.startsWith('import '))

test('the install guide has a browser example for published pages and one for the reader', () => {
  assert.deepEqual(
    browserExamples.map((source) => source.match(/@steamfield\/relay\/(bootstrap|reader)'/)?.[1]),
    ['bootstrap', 'reader'],
  )
})

for (const [index, contents] of browserExamples.entries())
  test(`browser example ${index + 1} bundles with its named imports and styles`, async () => {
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

test('the failed compile prints exactly the diagnostic the install guide shows', () => {
  const example = fences(install, 'js run').find((source) => source.includes('apii'))
  const [documented] = fences(install, 'text')
  const printed = execFileSync(process.execPath, ['--input-type=module', '-e', example], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.equal(printed, documented)
})

test('the author guide links to nothing outside the candidate', () => {
  const links = [...guide.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1])
  assert.deepEqual(links.filter((link) => !/^(https:\/\/|#|INSTALL\.md$)/.test(link)), [])
})

test('the install guide gives the content policy the web server is tested with', () => {
  const policy = read('scripts/web/server.mjs').match(/"(default-src [^"]+)"/)[1]
  assert.ok(fences(install, 'text').includes(policy + '\n'))
})

test('the install guide names every extension command and the installed extension', () => {
  const { contributes, publisher, name } = JSON.parse(read('apps/vscode/package.json'))
  const commands = contributes.commands.map(({ category, title }) => `**${category}: ${title}**`)
  assert.deepEqual(commands.filter((command) => !install.includes(command)), [])
  assert.ok(install.includes(`--uninstall-extension ${publisher}.${name}`))
})
