import test from 'node:test'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { runStep } from '../scripts/candidate/run-step.mjs'
import { packLibrary } from '../scripts/candidate/library.mjs'
import { collectNotices } from '../scripts/candidate/notices.mjs'
import { buildWeb } from '../scripts/web/build.mjs'
import { buildExtension } from '../apps/vscode/build.mjs'

const project = resolve(import.meta.dirname, '..')
const manifest = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))

function directory(t, files = {}) {
  const path = mkdtempSync(join(tmpdir(), 'relay-packaging-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(path, name)), { recursive: true })
    writeFileSync(join(path, name), typeof text === 'string' ? text : JSON.stringify(text))
  }
  return path
}
const files = (path) =>
  readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()

test('the library archive holds the build, its license, notices and README, and can be published', async (t) => {
  const output = directory(t)
  const name = await packLibrary({ project, output })
  assert.equal(name, 'steamfield-relay-0.2.0.tgz')
  assert.deepEqual(readdirSync(output), [name])
  execFileSync('tar', ['-xzf', name], { cwd: output })
  const root = join(output, 'package')
  assert.deepEqual(readdirSync(root).sort(), ['LICENSE', 'README.md', 'THIRD-PARTY-NOTICES.txt', 'dist', 'package.json'])
  for (const file of ['README.md', 'LICENSE'])
    assert.equal(readFileSync(join(root, file), 'utf8'), readFileSync(join(project, file), 'utf8'))
  const packed = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.private, true)
  assert.equal(packed.private, undefined)
  assert.equal(packed.license, 'MIT')
  assert.deepEqual(packed.publishConfig, { access: 'public' })
  assert.equal(packed.homepage, 'https://relay.steamfield.io')
  assert.equal(packed.repository.url, 'git+https://github.com/steamfield/relay.git')
  assert.deepEqual(packed.bugs, { url: 'https://github.com/steamfield/relay/issues' })
  assert.equal(packed.scripts, undefined)
  assert.equal(packed.devDependencies, undefined)
  assert.deepEqual(packed.bin, { relay: 'dist/cli/relay.js' })
  assert.ok(existsSync(join(root, packed.bin.relay)), packed.bin.relay)
  for (const guide of ['author-guide.md', 'large-systems.md'])
    assert.deepEqual(readFileSync(join(root, 'dist/cli/guide', guide)), readFileSync(join(project, 'docs', guide)))
  for (const key of ['name', 'version', 'type', 'engines', 'exports', 'dependencies'])
    assert.deepEqual(packed[key], manifest[key], key)
  for (const target of Object.values(packed.exports)) assert.ok(existsSync(join(root, target)), target)
  const notices = readFileSync(join(root, 'THIRD-PARTY-NOTICES.txt'), 'utf8')
  assert.match(notices, /elkjs 0\.12\.2[\s\S]*Eclipse Public License/)
  const effect = join(project, 'apps/cli/node_modules/effect')
  const { version } = JSON.parse(readFileSync(join(effect, 'package.json'), 'utf8'))
  const license = readFileSync(join(effect, 'LICENSE'), 'utf8').trimEnd()
  assert.ok(notices.includes(`\neffect ${version}\n\n${license}`), 'missing Effect license')
})

test('the packed command checks a file through the link npm creates in node_modules/.bin', async (t) => {
  const cwd = directory(t, { 'one.md': '```mermaid\nflowchart LR\n  a[App] --> b[API]\n  %%@relay 1\n```\n' })
  const archive = await packLibrary({ project, output: cwd })
  const modules = join(cwd, 'node_modules')
  const root = join(modules, '@steamfield/relay')
  mkdirSync(root, { recursive: true })
  execFileSync('tar', ['-xzf', archive, '--strip-components=1', '-C', root], { cwd })
  const packed = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  for (const name of Object.keys(packed.dependencies)) {
    mkdirSync(dirname(join(modules, name)), { recursive: true })
    symlinkSync(join(project, 'node_modules', name), join(modules, name))
  }
  const command = join(modules, '.bin/relay')
  mkdirSync(dirname(command))
  chmodSync(join(root, packed.bin.relay), 0o755)
  symlinkSync(join('..', packed.name, packed.bin.relay), command)
  const printed = execFileSync(command, ['check', 'one.md'], { cwd, encoding: 'utf8' })
  assert.match(printed, /^one\.md: 1 diagram, 2 parts\b/)
})

test('packing twice gives the same bytes', async (t) => {
  const [first, second] = [directory(t), directory(t)]
  const name = await packLibrary({ project, output: first })
  await packLibrary({ project, output: second })
  assert.deepEqual(readFileSync(join(first, name)), readFileSync(join(second, name)))
})

const library = {
  'package.json': { name: 'sample', version: '1.0.0', files: ['dist'], dependencies: {} },
  'dist/index.js': 'export {}',
  'README.md': '# Sample\n',
  LICENSE: 'Sample license\n',
}

test('a library without a bin packs without a CLI build', async (t) => {
  const output = directory(t)
  await packLibrary({ project: directory(t, library), output })
  assert.deepEqual(readdirSync(output), ['sample-1.0.0.tgz'])
})

for (const missing of ['dist/cli/relay.js', '.qa/cli-inputs.json']) {
  test(`packing a bin without ${missing} asks for a CLI build and leaves no archive`, async (t) => {
    const sample = {
      ...library,
      'package.json': { ...library['package.json'], bin: { relay: 'dist/cli/relay.js' } },
      'dist/cli/relay.js': '#!/usr/bin/env node\n',
      '.qa/cli-inputs.json': ['apps/cli/src/bin.ts'],
    }
    delete sample[missing]
    const output = directory(t)
    await assert.rejects(packLibrary({ project: directory(t, sample), output }), /npm run build:cli/)
    assert.deepEqual(readdirSync(output), [])
  })
}

for (const [missing, pattern] of [['README.md', /README\.md/], ['LICENSE', /LICENSE/], ['dist/index.js', /dist/]]) {
  test(`packing without ${missing} fails by name and leaves no archive`, async (t) => {
    const kept = Object.fromEntries(Object.entries(library).filter(([name]) => name !== missing))
    const output = directory(t)
    await assert.rejects(packLibrary({ project: directory(t, kept), output }), pattern)
    assert.deepEqual(readdirSync(output), [])
  })
}

const licensed = (name, version, text, extra = {}) => ({
  [`node_modules/${name}/package.json`]: { name, version, license: 'MIT', ...extra },
  [`node_modules/${name}/LICENSE`]: text,
})
const installed = {
  'package.json': { name: 'sample', version: '1.0.0', dependencies: { direct: '1.0.0' } },
  LICENSE: 'Own license',
  ...licensed('direct', '1.0.0', 'Direct license', { dependencies: { shared: '1.0.0' } }),
  // Two versions of one package: the nested copy is the one `direct` really loads.
  ...licensed('direct/node_modules/shared', '1.0.0', 'Nested license', { name: 'shared' }),
  ...licensed('shared', '2.0.0', 'Hoisted license'),
  ...licensed('@scope/bundled', '3.0.0', 'Bundled license'),
  ...licensed('unused', '4.0.0', 'Unused license'),
}

test('notices cover library dependencies and bundled packages, and nothing else', async (t) => {
  const text = await collectNotices(directory(t, installed), [
    'src/app.mjs',
    'node_modules/@scope/bundled/lib/index.js',
    'node_modules/@scope/bundled/lib/other.js',
  ])
  assert.match(text, /^Relay is available under this license:\n\nOwn license\n\n/)
  for (const [heading, body] of [
    ['direct 1.0.0', 'Direct license'],
    ['shared 1.0.0', 'Nested license'],
    ['@scope/bundled 3.0.0', 'Bundled license'],
  ]) {
    assert.equal(text.split(heading).length, 2, heading)
    assert.equal(text.split(body).length, 2, body)
  }
  assert.doesNotMatch(text, /Hoisted license|Unused license|unused|shared 2/)
})

test('a package without a license text stops the build by name', async (t) => {
  const files = { ...installed }
  delete files['node_modules/direct/node_modules/shared/LICENSE']
  await assert.rejects(collectNotices(directory(t, files), []), /shared/)
})

test('a bundle input outside the project is refused', async (t) => {
  await assert.rejects(
    collectNotices(directory(t, installed), ['../elsewhere/node_modules/other/index.js']),
    /\.\.\/elsewhere\/node_modules\/other\/index\.js/,
  )
})

// Check emitted inputs, including shared chunks. The module graph also lists unused re-exports.
for (const [entry, options] of [
  ['apps/web/app.mjs', {
    format: 'esm', splitting: true, loader: { '.md': 'text' },
    external: ['node:fs'], // The static build reads the examples at build time.
  }],
  ['apps/vscode/src/host.mjs', {
    format: 'cjs', platform: 'node', external: ['vscode'],
    alias: Object.fromEntries(Object.entries(manifest.exports).map(([key, path]) => [
      key.replace('.', '@steamfield/relay'), join(project, path),
    ])),
  }],
]) {
  test(entry + ' starts with SVG export and without either compiler', async () => {
    const { metafile } = await build({
      entryPoints: [entry], outdir: 'out', write: false, bundle: true, minify: true,
      target: 'es2023', metafile: true, ...options,
    })
    const outputs = metafile.outputs
    const startup = new Set([Object.values(outputs).find((file) => file.entryPoint === entry)])
    for (const file of startup) {
      for (const link of file.imports)
        if (!link.external && link.kind !== 'dynamic-import') startup.add(outputs[link.path])
    }
    // An entry that only passes a helper on is listed too, with nothing of its own in the bundle.
    const inputs = [...startup].flatMap((file) =>
      Object.entries(file.inputs).flatMap(([path, { bytesInOutput }]) => (bytesInOutput ? [path] : [])))
    assert.ok(inputs.includes('dist/render/svg.js'))
    const parser = /node_modules\/(@mermaid-js|markdown-it|remark-parse)\//
    assert.deepEqual(inputs.filter((path) => parser.test(path)), [])
    assert.deepEqual(inputs.filter((path) => /^dist\/(markdown|source)\//.test(path)), [])
  })
}

test('the web build fills the chosen directory and is the same every time', async (t) => {
  const [first, second] = [directory(t, { 'stale.js': 'stale' }), directory(t)]
  const { inputs } = await buildWeb({ output: first })
  await buildWeb({ output: second })
  const names = files(first).map((path) => path.slice(first.length + 1))
  for (const name of ['index.html', 'app.js', 'app.css', 'embed.html', 'embed.js', 'reader.css', 'worker.js'])
    assert.ok(names.includes(name), name)
  assert.ok(!names.includes('stale.js'))
  assert.deepEqual(names.filter((name) => name.endsWith('.map')), [])
  assert.deepEqual(files(second).map((path) => path.slice(second.length + 1)), names)
  for (const name of names) {
    const bytes = readFileSync(join(first, name))
    assert.deepEqual(readFileSync(join(second, name)), bytes, name)
    assert.ok(!bytes.includes(project) && !bytes.includes(first), name + ' contains a local path')
  }
  for (const name of ['elkjs', 'markdown-it', '@steamfield/ui'])
    assert.ok(inputs.some((path) => path.startsWith(`node_modules/${name}/`)), name)
})

test('the extension carries its notices and is the same every time', async (t) => {
  const output = directory(t)
  const paths = ['first.vsix', 'second.vsix'].map((name) => join(output, name))
  const seen = []
  for (const path of paths) {
    const { inputs } = await buildExtension({
      output: path,
      notices: async (inputs) => {
        seen.push(inputs)
        return 'Extension notices\n'
      },
    })
    assert.deepEqual(inputs, seen.at(-1))
  }
  for (const name of ['elkjs', 'markdown-it', '@steamfield/ui'])
    assert.ok(seen[0].some((path) => path.startsWith(`node_modules/${name}/`)), name)
  assert.deepEqual(readFileSync(paths[0]), readFileSync(paths[1]))
  assert.equal(
    execFileSync('unzip', ['-p', paths[0], 'extension/THIRD-PARTY-NOTICES.txt'], { encoding: 'utf8' }),
    'Extension notices\n',
  )
  // A store refuses a listing whose manifest names a file the archive doesn't have.
  const packed = execFileSync('zipinfo', ['-1', paths[0]], { encoding: 'utf8' }).split('\n')
  const listing = execFileSync('unzip', ['-p', paths[0], 'extension.vsixmanifest'], { encoding: 'utf8' })
  const assets = [...listing.matchAll(/<Asset Type="[^"]*\.(\w+)" Path="([^"]+)"/g)]
  assert.deepEqual(assets.map(([, type]) => type).sort(), ['Changelog', 'Default', 'Details', 'License', 'Manifest'])
  assert.deepEqual(assets.filter(([, , path]) => !packed.includes(path)), [])
  // Both builds can finish inside one clock tick, so also check that no real time was stored.
  const times = execFileSync('zipinfo', ['-T', paths[0]], { encoding: 'utf8' }).match(/\d{8}\.\d{6}/g)
  assert.deepEqual([...new Set(times)], ['19800101.000000'])
})

test('a build step that fails in its own process reports its reason', async (t) => {
  const output = join(directory(t), 'missing')
  await assert.rejects(runStep('library', { project, output, staging: directory(t) }), (error) => {
    assert.match(error.message, /Cannot pack library|ENOENT.*missing/)
    assert.equal(error.cause.status, 1)
    return true
  })
})
