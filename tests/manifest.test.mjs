import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { archive } from '../scripts/candidate/archive.mjs'
import { assemble } from '../scripts/candidate/assemble.mjs'
import { freeze } from '../scripts/candidate/freeze.mjs'
import { verifyManifest } from '../scripts/candidate/manifest.mjs'
import { openCandidate } from '../scripts/candidate/open.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args], { cwd, encoding: 'utf8' }).trim()

/** A small installed project with the files the manifest reads. Each test gets its own checkout of it. */
let template
let temporary
const changedEnvironment = ['TMPDIR', 'NODE_DISABLE_COMPILE_CACHE']
const originalEnvironment = changedEnvironment.map((name) => process.env[name])
before(() => {
  template = mkdtempSync(join(tmpdir(), 'relay-template-'))
  temporary = mkdtempSync(join(tmpdir(), 'relay-temporary-'))
  const files = {
    '.gitignore': 'node_modules/\ndist/\n',
    'package.json': JSON.stringify({
      name: 'sample',
      version: '1.0.0',
      private: true,
      devDependencies: { 'playwright-core': 'file:vendor/playwright-core' },
    }),
    'vendor/playwright-core/package.json': JSON.stringify({ name: 'playwright-core', version: '9.8.7' }),
    'vendor/playwright-core/browsers.json': JSON.stringify({
      browsers: [
        { name: 'chromium', revision: '1', browserVersion: '150.0' },
        { name: 'webkit', revision: '2', browserVersion: '26.0' },
      ],
    }),
    'apps/vscode/package.json': JSON.stringify({ engines: { vscode: '^1.150.0' } }),
    'Examples/shop.md': '# Shop\n',
    'Examples/nested/éclair.md': '# Second\n',
    'pilot/ballot.md': '# Ballot\n',
  }
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(template, name)), { recursive: true })
    writeFileSync(join(template, name), text)
  }
  execFileSync('npm', ['install', '--package-lock-only', '--offline', '--no-audit', '--no-fund'], { cwd: template })
  // Every temporary directory the code creates lands here, so a test can see one that was left behind.
  process.env.TMPDIR = temporary
  // npm would otherwise keep its own compile cache there.
  process.env.NODE_DISABLE_COMPILE_CACHE = '1'
})
after(() => {
  for (const [index, name] of changedEnvironment.entries()) {
    if (originalEnvironment[index] === undefined) delete process.env[name]
    else process.env[name] = originalEnvironment[index]
  }
  rmSync(template, { recursive: true, force: true })
  rmSync(temporary, { recursive: true, force: true })
})

const zipStep = (file, kind, files) => async ({ project, output, staging }) => {
  for (const [name, content] of Object.entries(files(project))) writeFileSync(join(staging, name), content)
  await archive(staging, join(output, file))
  return [{ file, kind }]
}
const fileStep = (file, kind, content) => async ({ project, output }) => {
  writeFileSync(join(output, file), typeof content === 'function' ? content(project) : content)
  return [{ file, kind }]
}
const steps = {
  web: zipStep('relay-web.zip', 'web', (project) => ({
    'index.html': readFileSync(join(project, 'Examples/shop.md')),
    'files.txt': readdirSync(project).filter((name) => name !== 'node_modules').sort().join('\n'),
  })),
  library: fileStep('sample-1.0.0.tgz', 'library', 'library'),
  site: zipStep('relay-example-site.zip', 'site', () => ({ 'index.html': 'site' })),
  extension: fileStep('sample-1.0.0.vsix', 'extension', 'extension'),
  guides: fileStep('INSTALL.md', 'guide', '# Install\n'),
}

function checkout(t) {
  // Outside the watched temporary directory, so only leftovers from the code show up there.
  const root = mkdtempSync(join(dirname(template), 'relay-checkout-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const project = join(root, 'project with space')
  cpSync(template, project, { recursive: true })
  git(project, 'init', '-q')
  git(project, 'add', '.')
  git(project, 'commit', '-qm', 'Sample')
  const options = { project, output: join(root, 'candidate'), allowDirty: false, steps, inputs: ['pilot', 'Examples'] }
  return { root, project, output: options.output, build: (changes) => assemble({ ...options, ...changes }) }
}
const contents = (directory) =>
  Object.fromEntries(readdirSync(directory).sort().map((name) => [name, sha256(readFileSync(join(directory, name)))]))

test('a candidate names its commit, tools, artifacts and inputs by content', async (t) => {
  const { project, output, build } = checkout(t)
  const manifest = await build()
  const artifact = (file, kind) => {
    const bytes = readFileSync(join(output, file))
    return { file, kind, bytes: bytes.length, sha256: sha256(bytes) }
  }
  const expected = {
    schema: 1,
    candidate: '',
    source: {
      revision: git(project, 'rev-parse', 'HEAD'),
      dirty: false,
      lockfile: sha256(readFileSync(join(project, 'package-lock.json'))),
    },
    tools: {
      node: process.version,
      npm: execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim(),
      playwright: '9.8.7',
      chromium: '150.0',
      webkit: '26.0',
      vscode: '^1.150.0',
    },
    artifacts: [
      artifact('INSTALL.md', 'guide'),
      artifact('relay-example-site.zip', 'site'),
      artifact('relay-web.zip', 'web'),
      artifact('sample-1.0.0.tgz', 'library'),
      artifact('sample-1.0.0.vsix', 'extension'),
    ],
    inputs: [
      { file: 'Examples/nested/éclair.md', sha256: sha256('# Second\n') },
      { file: 'Examples/shop.md', sha256: sha256('# Shop\n') },
      { file: 'pilot/ballot.md', sha256: sha256('# Ballot\n') },
    ],
  }
  const text = (value) => JSON.stringify(value, null, 2) + '\n'
  expected.candidate = sha256(text(expected)).slice(0, 12)
  assert.deepEqual(manifest, expected)
  assert.equal(readFileSync(join(output, 'manifest.json'), 'utf8'), text(expected))
  assert.deepEqual(await verifyManifest(output), expected)
  assert.deepEqual(readdirSync(temporary), [])
})

test('building one commit twice gives the same files', async (t) => {
  const { root, output, build } = checkout(t)
  await build()
  await build({ output: join(root, 'second') })
  assert.deepEqual(contents(join(root, 'second')), contents(output))
})

test('changing a pilot file changes the candidate even when every artifact is the same', async (t) => {
  const { project, build } = checkout(t)
  const first = await build()
  writeFileSync(join(project, 'pilot/ballot.md'), '# Another ballot\n')
  const second = await build({ allowDirty: true })
  assert.deepEqual(second.artifacts, first.artifacts)
  assert.notEqual(second.candidate, first.candidate)
})

test('ignored build output in the checkout never reaches a step', async (t) => {
  const { root, project, output, build } = checkout(t)
  mkdirSync(join(project, 'dist'))
  writeFileSync(join(project, 'dist/stale.js'), 'stale')
  await build()
  const files = execFileSync('unzip', ['-p', join(output, 'relay-web.zip'), 'files.txt'], { encoding: 'utf8', cwd: root })
  assert.deepEqual(files.split('\n'), [
    '.gitignore', 'Examples', 'apps', 'package-lock.json', 'package.json', 'pilot', 'vendor',
  ])
})

test('local changes stop the build and are named', async (t) => {
  const { project, output, build } = checkout(t)
  writeFileSync(join(project, 'Examples/shop.md'), '# Edited\n')
  await assert.rejects(build(), /Examples\/shop\.md/)
  assert.equal(existsSync(output), false)
  assert.deepEqual(readdirSync(temporary), [])
})

test('allowed local changes are built and marked', async (t) => {
  const { project, output, build } = checkout(t)
  writeFileSync(join(project, 'Examples/shop.md'), '# Edited\n')
  writeFileSync(join(project, 'untracked.md'), 'new')
  rmSync(join(project, 'Examples/nested'), { recursive: true })
  const manifest = await build({ allowDirty: true })
  assert.equal(manifest.source.dirty, true)
  assert.deepEqual(manifest.inputs.map(({ file }) => file), ['Examples/shop.md', 'pilot/ballot.md'])
  const page = (name) => execFileSync('unzip', ['-p', join(output, 'relay-web.zip'), name], { encoding: 'utf8' })
  assert.equal(page('index.html'), '# Edited\n')
  assert.match(page('files.txt'), /^untracked\.md$/m)
})

for (const [name, broken, message] of [
  ['throws', async () => { throw new Error('bundler stopped') }, /site[\s\S]*bundler stopped/],
  ['reports a file it did not write', async () => [{ file: 'ghost.zip', kind: 'site' }], /site[\s\S]*ghost\.zip/],
  ['writes a file it does not report', async ({ output }) => { writeFileSync(join(output, 'extra.txt'), ''); return [] }, /extra\.txt/],
]) {
  test(`the previous candidate survives a step that ${name}`, async (t) => {
    const { root, output, build } = checkout(t)
    await build()
    const previous = contents(output)
    await assert.rejects(build({ steps: { ...steps, site: broken } }), (error) => {
      assert.match(error.message, message)
      return true
    })
    assert.deepEqual(contents(output), previous)
    assert.deepEqual(readdirSync(root).sort(), ['candidate', 'project with space'])
    assert.deepEqual(readdirSync(temporary), [])
  })
}

test('an input that does not exist stops the build by name', async (t) => {
  const { build } = checkout(t)
  await assert.rejects(build({ inputs: ['Examples', 'missing.md'] }), /missing\.md/)
})

test('a directory outside git cannot be built', async (t) => {
  const { project, build } = checkout(t)
  rmSync(join(project, '.git'), { recursive: true })
  await assert.rejects(build(), /git/i)
})

const edit = (output, change) => {
  const path = join(output, 'manifest.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  change(manifest)
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n')
}
for (const [name, damage, message] of [
  ['a changed byte', (d) => writeFileSync(join(d, 'INSTALL.md'), '# install\n'), /INSTALL\.md/],
  ['a missing file', (d) => rmSync(join(d, 'relay-web.zip')), /relay-web\.zip/],
  ['an extra file', (d) => writeFileSync(join(d, 'notes.txt'), ''), /notes\.txt/],
  ['no manifest', (d) => rmSync(join(d, 'manifest.json')), /manifest\.json/],
  ['a malformed manifest', (d) => writeFileSync(join(d, 'manifest.json'), '{'), /manifest\.json/],
  ['a manifest without artifacts', (d) => writeFileSync(join(d, 'manifest.json'), '{"schema":1}'), /manifest\.json/],
  ['an unknown schema', (d) => edit(d, (m) => { m.schema = 2 }), /schema.*2/i],
  ['an edited manifest', (d) => edit(d, (m) => { m.source.revision = '0'.repeat(40) }), /manifest\.json/],
  ['a path outside the directory', (d) => edit(d, (m) => { m.artifacts[0].file = '../INSTALL.md' }), /\.\.\/INSTALL\.md/],
]) {
  test(`verification rejects ${name}, and so do opening and freezing`, async (t) => {
    const { root, output, build } = checkout(t)
    await build()
    damage(output)
    await assert.rejects(verifyManifest(output), message)
    await assert.rejects(openCandidate(output), message)
    await assert.rejects(freeze({ from: output, to: join(root, 'frozen') }), message)
    assert.equal(existsSync(join(root, 'frozen')), false)
    assert.deepEqual(readdirSync(temporary), [])
  })
}

test('an opened candidate offers each artifact and removes its files on close', async (t) => {
  const { output, build } = checkout(t)
  const manifest = await build()
  const opened = await openCandidate(output)
  assert.deepEqual(opened.manifest, manifest)
  assert.equal(readFileSync(opened.library, 'utf8'), 'library')
  assert.equal(readFileSync(opened.extension, 'utf8'), 'extension')
  assert.equal(readFileSync(join(opened.web, 'index.html'), 'utf8'), '# Shop\n')
  assert.equal(readFileSync(join(opened.site, 'index.html'), 'utf8'), 'site')
  await opened.close()
  assert.deepEqual(readdirSync(temporary), [])
})

test('an archive entry that leaves its directory is refused before anything is unpacked', async (t) => {
  const { output, build } = checkout(t)
  await build({
    steps: {
      ...steps,
      web: async ({ output, staging }) => {
        mkdirSync(join(staging, 'inside'))
        writeFileSync(join(staging, 'escape.txt'), '')
        execFileSync('zip', ['-q', join(output, 'relay-web.zip'), '../escape.txt'], { cwd: join(staging, 'inside') })
        return [{ file: 'relay-web.zip', kind: 'web' }]
      },
    },
  })
  await assert.rejects(openCandidate(output), /relay-web\.zip[\s\S]*\.\.\/escape\.txt/)
  assert.deepEqual(readdirSync(temporary), [])
})

test('freezing copies a clean candidate into an empty or new location', async (t) => {
  const { root, output, build } = checkout(t)
  const manifest = await build()
  const to = join(root, 'evidence', 'artifacts')
  assert.deepEqual(await freeze({ from: output, to }), manifest)
  assert.deepEqual(contents(to), contents(output))
})

test('freezing never overwrites files that are already there', async (t) => {
  const { root, output, build } = checkout(t)
  await build()
  const to = join(root, 'frozen')
  mkdirSync(to)
  writeFileSync(join(to, 'keep.txt'), 'keep')
  await assert.rejects(freeze({ from: output, to }), /frozen/)
  assert.deepEqual(readdirSync(to), ['keep.txt'])
})

test('a candidate with local changes cannot be frozen', async (t) => {
  const { root, project, output, build } = checkout(t)
  appendFileSync(join(project, 'Examples/shop.md'), 'More\n')
  await build({ allowDirty: true })
  await assert.rejects(freeze({ from: output, to: join(root, 'frozen') }), /local changes|dirty/i)
  assert.equal(existsSync(join(root, 'frozen')), false)
})
