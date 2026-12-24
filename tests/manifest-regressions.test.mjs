/** Edge cases of exporting, assembling, reading, opening and freezing a candidate. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { archive } from '../scripts/candidate/archive.mjs'
import { assemble } from '../scripts/candidate/assemble.mjs'
import { freeze } from '../scripts/candidate/freeze.mjs'
import { buildManifest, serialize, verifyManifest } from '../scripts/candidate/manifest.mjs'
import { openCandidate } from '../scripts/candidate/open.mjs'
import { exportSource } from '../scripts/candidate/source.mjs'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args], { cwd, encoding: 'utf8' }).trim()

const workspaceRoot = tmpdir()
const changedEnvironment = ['TMPDIR', 'NODE_DISABLE_COMPILE_CACHE']
const originalEnvironment = Object.fromEntries(changedEnvironment.map((name) => [name, process.env[name]]))
let temporary
before(() => {
  temporary = mkdtempSync(join(workspaceRoot, 'relay-regressions-temporary-'))
  // Temporary directories the code creates land here, so a test can see one that was left behind.
  process.env.TMPDIR = temporary
  // npm keeps Node's compile cache in TMPDIR, which would look like a leftover.
  process.env.NODE_DISABLE_COMPILE_CACHE = '1'
})
after(() => {
  for (const name of changedEnvironment) {
    if (originalEnvironment[name] === undefined) delete process.env[name]
    else process.env[name] = originalEnvironment[name]
  }
  rmSync(temporary, { recursive: true, force: true })
})

const directory = (t) => {
  const root = mkdtempSync(join(workspaceRoot, 'relay-regressions-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}
const write = (root, files) => {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), content)
  }
}

const devDependencies = { 'playwright-core': 'file:vendor/playwright-core' }
const projectFiles = {
  '.gitignore': 'node_modules/\n',
  'package.json': JSON.stringify({ name: 'sample', version: '1.0.0', devDependencies }),
  'package-lock.json': JSON.stringify({
    name: 'sample',
    version: '1.0.0',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: 'sample', version: '1.0.0', devDependencies },
      'node_modules/playwright-core': { resolved: 'vendor/playwright-core', link: true },
      'vendor/playwright-core': { version: '9.8.7', dev: true },
    },
  }),
  'vendor/playwright-core/package.json': JSON.stringify({ name: 'playwright-core', version: '9.8.7' }),
  'vendor/playwright-core/browsers.json': JSON.stringify({
    browsers: ['chromium', 'webkit'].map((name) => ({ name, browserVersion: '1.0' })),
  }),
  'apps/vscode/package.json': JSON.stringify({ engines: { vscode: '^1.0.0' } }),
  'Examples/shop.md': '# Shop\n',
}
function checkout(t, files = {}) {
  const root = directory(t)
  const project = join(root, 'project')
  write(project, { ...projectFiles, ...files })
  git(project, 'init', '-q')
  git(project, 'add', '.')
  git(project, 'commit', '-qm', 'Sample')
  return { root, project }
}

const oddNames = ['with space.md', 'éclair.md', 'say "hi".md', ' leading.md']
const oddFiles = Object.fromEntries(oddNames.map((name) => [`Examples/${name}`, name]))
for (const [name, dirty] of [['a commit', false], ['a changed working tree', true]]) {
  test(`exporting ${name} keeps unusual file names and links`, async (t) => {
    const { project } = checkout(t, oddFiles)
    symlinkSync('shop.md', join(project, 'Examples/link.md'))
    git(project, 'add', '.')
    git(project, 'commit', '-qm', 'Link')
    if (dirty) write(project, { 'Examples/new é file.md': 'new' })
    const source = await exportSource({ project, allowDirty: dirty })
    t.after(source.close)
    const expected = ['link.md', 'shop.md', ...oddNames, ...(dirty ? ['new é file.md'] : [])]
    assert.deepEqual(readdirSync(join(source.directory, 'Examples')).sort(), expected.sort())
    for (const file of oddNames) assert.equal(readFileSync(join(source.directory, 'Examples', file), 'utf8'), file)
    assert.equal(readlinkSync(join(source.directory, 'Examples/link.md')), 'shop.md')
    assert.equal(source.dirty, dirty)
    await source.close()
    assert.deepEqual(readdirSync(temporary), [])
  })
}

test('local changes in files with unusual names are named as they are written', async (t) => {
  const { project } = checkout(t, oddFiles)
  for (const name of oddNames) write(project, { [`Examples/${name}`]: 'edited' })
  await assert.rejects(exportSource({ project, allowDirty: false }), (error) => {
    for (const name of oddNames) assert.ok(error.message.includes(`Examples/${name}`), error.message)
    return true
  })
})

test('a deleted tracked file stops a clean build by name', async (t) => {
  const { project } = checkout(t)
  rmSync(join(project, 'Examples/shop.md'))
  await assert.rejects(exportSource({ project, allowDirty: false }), /Examples\/shop\.md/)
})

test('a tracked file replaced by a directory is exported as that directory', async (t) => {
  const { project } = checkout(t, { notes: 'old' })
  rmSync(join(project, 'notes'))
  write(project, { 'notes/today.md': 'new' })
  const source = await exportSource({ project, allowDirty: true })
  t.after(source.close)
  assert.equal(readFileSync(join(source.directory, 'notes/today.md'), 'utf8'), 'new')
})

test('an edit hidden with skip-worktree does not reach a build marked clean', async (t) => {
  const { project } = checkout(t)
  git(project, 'update-index', '--skip-worktree', 'Examples/shop.md')
  write(project, { 'Examples/shop.md': '# Hidden edit\n' })
  const source = await exportSource({ project, allowDirty: false })
  t.after(source.close)
  assert.equal(source.dirty, false)
  assert.equal(readFileSync(join(source.directory, 'Examples/shop.md'), 'utf8'), '# Shop\n')
})

test('a nested repository is refused by name instead of being left out', async (t) => {
  const { project } = checkout(t)
  write(project, { 'nested/file.md': '' })
  git(join(project, 'nested'), 'init', '-q')
  await assert.rejects(exportSource({ project, allowDirty: true }), /nested\/ is a separate git repository/)
  assert.deepEqual(readdirSync(temporary), [])
})

test('a committed submodule is refused by name, since its files are not in the commit', async (t) => {
  const { project } = checkout(t)
  const commit = git(project, 'rev-parse', 'HEAD')
  git(project, 'update-index', '--add', '--cacheinfo', `160000,${commit},Examples/sub`)
  git(project, 'commit', '-qm', 'Add a submodule')
  mkdirSync(join(project, 'Examples/sub'))
  await assert.rejects(exportSource({ project, allowDirty: false }), /Examples\/sub is a separate git repository/)
  assert.deepEqual(readdirSync(temporary), [])
})

test('a folder inside a checkout is not taken for the project', async (t) => {
  const { project } = checkout(t)
  await assert.rejects(exportSource({ project: join(project, 'apps'), allowDirty: false }), /apps.*not its root/)
})

test('a failed install is reported as the npm error for that project and leaves nothing behind', async (t) => {
  const { project } = checkout(t, { 'package-lock.json': '{}' })
  await assert.rejects(exportSource({ project, allowDirty: false }), (error) => {
    assert.ok(error.message.includes(project))
    assert.match(error.message, /npm error/)
    assert.ok(error.cause)
    return true
  })
  assert.deepEqual(readdirSync(temporary), [])
})

/** The command's own install: a folder with a manifest, a lockfile and one linked dependency. */
const commandFiles = {
  'apps/cli/package.json': JSON.stringify({ name: 'command', version: '1.0.0', dependencies: { radio: 'file:radio' } }),
  'apps/cli/package-lock.json': JSON.stringify({
    name: 'command',
    version: '1.0.0',
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: 'command', version: '1.0.0', dependencies: { radio: 'file:radio' } },
      'node_modules/radio': { resolved: 'radio', link: true },
      radio: { version: '2.0.0' },
    },
  }),
  'apps/cli/radio/package.json': JSON.stringify({ name: 'radio', version: '2.0.0' }),
}

test('a clean export installs the command from its own lockfile', async (t) => {
  const { project } = checkout(t, commandFiles)
  const source = await exportSource({ project, allowDirty: false })
  t.after(source.close)
  const installed = JSON.parse(readFileSync(join(source.directory, 'apps/cli/node_modules/radio/package.json'), 'utf8'))
  assert.deepEqual(installed, { name: 'radio', version: '2.0.0' })
})

test('a command that cannot be installed is reported by its own folder and leaves nothing behind', async (t) => {
  const { project } = checkout(t, { ...commandFiles, 'apps/cli/package-lock.json': '{}' })
  await assert.rejects(exportSource({ project, allowDirty: false }), (error) => {
    assert.ok(error.message.includes(join(project, 'apps/cli')), error.message)
    assert.match(error.message, /npm error/)
    return true
  })
  assert.deepEqual(readdirSync(temporary), [])
})

const stepNames = ['guides', 'extension', 'site', 'library', 'web']
const kinds = { guides: 'guide', extension: 'extension', site: 'site', library: 'library', web: 'web' }
const stepsWith = (changes = {}) => ({
  ...Object.fromEntries(
    stepNames.map((name) => [
      name,
      async ({ output }) => {
        writeFileSync(join(output, name), name)
        return [{ file: name, kind: kinds[name] }]
      },
    ]),
  ),
  ...changes,
})
const build = ({ root, project }, changes) =>
  assemble({ project, output: join(root, 'out/candidate'), allowDirty: false, steps: stepsWith(), inputs: ['Examples'], ...changes })

test('steps run in build order and each starts with its own empty staging directory', async (t) => {
  const fixture = checkout(t)
  const runs = []
  const steps = Object.fromEntries(
    Object.entries(stepsWith()).map(([name, step]) => [
      name,
      async (context) => {
        runs.push({ name, staging: context.staging, found: readdirSync(context.staging) })
        writeFileSync(join(context.staging, 'scratch'), '')
        return step(context)
      },
    ]),
  )
  await build(fixture, { steps })
  assert.deepEqual(runs.map(({ name }) => name), ['web', 'library', 'site', 'extension', 'guides'])
  assert.deepEqual(runs.flatMap(({ found }) => found), [])
  assert.equal(new Set(runs.map(({ staging }) => staging)).size, runs.length)
  assert.deepEqual(readdirSync(join(fixture.root, 'out')), ['candidate'])
  assert.deepEqual(readdirSync(temporary), [])
})

test('an artifact reported with a path is refused by name', async (t) => {
  const fixture = checkout(t)
  const guides = async ({ output }) => {
    write(output, { 'docs/INSTALL.md': '' })
    return [{ file: 'docs/INSTALL.md', kind: 'guide' }]
  }
  await assert.rejects(build(fixture, { steps: stepsWith({ guides }) }), /docs\/INSTALL\.md/)
  assert.deepEqual(readdirSync(join(fixture.root, 'out')), [])
})

test('a directory that is not a candidate is never replaced', async (t) => {
  const fixture = checkout(t)
  const output = join(fixture.root, 'out/candidate')
  write(output, { 'thesis.txt': 'keep' })
  await assert.rejects(build(fixture), /not a candidate/)
  assert.deepEqual(readdirSync(output), ['thesis.txt'])
})

for (const [name, change, files] of [
  ["another tool's manifest.json", (output) => {
    rmSync(output, { recursive: true })
    write(output, { 'manifest.json': '{"manifest_version":3}', 'src/work.js': 'keep' })
  }, ['manifest.json', 'src']],
  ['notes added beside a candidate', (output) => write(output, { 'notes.txt': 'keep' }),
    ['extension', 'guides', 'library', 'manifest.json', 'notes.txt', 'site', 'web']],
])
  test(`a build never deletes ${name}`, async (t) => {
    const fixture = checkout(t)
    const output = join(fixture.root, 'out/candidate')
    await build(fixture)
    change(output)
    await assert.rejects(build(fixture), /Cannot replace .*candidate/)
    assert.deepEqual(readdirSync(output).sort(), files)
  })

test('a step that produces nothing stops the build by kind', async (t) => {
  const fixture = checkout(t)
  await assert.rejects(build(fixture, { steps: stepsWith({ library: async () => [] }) }), /no library artifact/)
  assert.deepEqual(readdirSync(join(fixture.root, 'out')), [])
})

test('a rebuild replaces the whole previous candidate', async (t) => {
  const fixture = checkout(t)
  await build(fixture)
  const guides = async ({ output }) => {
    writeFileSync(join(output, 'renamed'), '')
    return [{ file: 'renamed', kind: 'guide' }]
  }
  await build(fixture, { steps: stepsWith({ guides }) })
  const names = ['extension', 'library', 'manifest.json', 'renamed', 'site', 'web']
  assert.deepEqual(readdirSync(join(fixture.root, 'out/candidate')).sort(), names)
})

/** A candidate written straight to disk, for the reading side. `change` edits its files before they are hashed. */
async function candidate(t, change = () => {}) {
  const root = directory(t)
  const [output, project, page] = ['candidate', 'project', 'page'].map((name) => join(root, name))
  write(project, { 'Examples/shop.md': '# Shop\n', 'Language.md': '# Language\n' })
  write(page, { 'index.html': 'page' })
  write(output, { 'a.tgz': 'library', 'b.vsix': 'extension' })
  await archive(page, join(output, 'site.zip'))
  await archive(page, join(output, 'web.zip'))
  const artifacts = [
    { file: 'web.zip', kind: 'web' },
    { file: 'a.tgz', kind: 'library' },
    { file: 'site.zip', kind: 'site' },
    { file: 'b.vsix', kind: 'extension' },
  ]
  change(output, artifacts)
  const manifest = await buildManifest({
    project,
    directory: output,
    source: { revision: 'a'.repeat(40), dirty: false, lockfile: 'b'.repeat(64) },
    tools: { node: '1', npm: '1', playwright: '1', chromium: '1', webkit: '1', vscode: '1' },
    artifacts,
    inputs: ['Language.md', 'Examples', 'Examples/shop.md'],
  })
  writeFileSync(join(output, 'manifest.json'), serialize(manifest))
  return { root, output, manifest }
}

test('an input listed twice is described once', async (t) => {
  const { manifest } = await candidate(t)
  assert.deepEqual(manifest.inputs.map(({ file }) => file), ['Examples/shop.md', 'Language.md'])
})

/** Edits a manifest and gives it a matching ID, so only the structure checks can object. */
const rewrite = (output, change) => {
  const path = join(output, 'manifest.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  change(manifest)
  const text = () => JSON.stringify(manifest, null, 2) + '\n'
  manifest.candidate = ''
  manifest.candidate = sha256(text()).slice(0, 12)
  writeFileSync(path, text())
}
for (const [name, change, message] of [
  ['an unknown field', (m) => { m.builtBy = 'someone' }, /keys/],
  ['a missing tool', (m) => { delete m.tools.webkit }, /tools.*webkit/],
  ['a dirty flag that is not a boolean', (m) => { m.source.dirty = 'false' }, /source\.dirty/],
  ['a short revision', (m) => { m.source.revision = 'abc123' }, /source\.revision/],
  ['an unknown kind', (m) => { m.artifacts[0].kind = 'binary' }, /a\.tgz.*binary/],
  ['a repeated artifact', (m) => { m.artifacts.splice(1, 0, m.artifacts[0]) }, /sorted without repeats.*a\.tgz/],
  ['unsorted artifacts', (m) => { m.artifacts.reverse() }, /sorted without repeats/],
  ['an artifact path with a backslash', (m) => { m.artifacts[0].file = 'a\\b.tgz' }, /a\\\\b\.tgz/],
  ['the manifest listed as an artifact', (m) => { m.artifacts[2].file = 'manifest.json' }, /cannot be named manifest\.json/],
  ['an input outside the project', (m) => { m.inputs[0].file = '../secret.md' }, /\.\.\/secret\.md/],
]) {
  test(`a manifest with ${name} is rejected even when its ID matches`, async (t) => {
    const { output } = await candidate(t)
    rewrite(output, change)
    await assert.rejects(verifyManifest(output), message)
  })
}

test('a reformatted manifest is rejected because the ID covers its exact text', async (t) => {
  const { output, manifest } = await candidate(t)
  writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest))
  await assert.rejects(verifyManifest(output), /manifest\.json.*two-space JSON/)
})

test('an artifact replaced by a link to the same bytes is rejected', async (t) => {
  const { root, output } = await candidate(t)
  renameSync(join(output, 'a.tgz'), join(root, 'elsewhere.tgz'))
  symlinkSync(join(root, 'elsewhere.tgz'), join(output, 'a.tgz'))
  await assert.rejects(verifyManifest(output), /a\.tgz is not a regular file/)
})

for (const [name, change, message] of [
  ['a damaged archive', (output) => writeFileSync(join(output, 'site.zip'), 'not a zip'), /site\.zip/],
  ['an archive with a link', (output) => {
    rmSync(join(output, 'web.zip'))
    symlinkSync('a.tgz', join(output, 'link'))
    execFileSync('zip', ['-q', '-y', 'web.zip', 'link'], { cwd: output })
    rmSync(join(output, 'link'))
  }, /web\.zip: link is not a regular file/],
  ['no site', (_, artifacts) => artifacts.splice(2, 1), /site/],
]) {
  test(`opening a candidate with ${name} fails by name and leaves nothing behind`, async (t) => {
    const { output } = await candidate(t, (directory, artifacts) => {
      change(directory, artifacts)
      if (!artifacts.some(({ kind }) => kind === 'site')) rmSync(join(directory, 'site.zip'))
    })
    await assert.rejects(openCandidate(output), message)
    assert.deepEqual(readdirSync(temporary), [])
  })
}

test('freezing fills an empty directory and leaves nothing beside it', async (t) => {
  const { root, output, manifest } = await candidate(t)
  const to = join(root, 'kept/artifacts')
  mkdirSync(to, { recursive: true })
  assert.deepEqual(await freeze({ from: output, to }), manifest)
  assert.deepEqual(await verifyManifest(to), manifest)
  assert.deepEqual(readdirSync(join(root, 'kept')), ['artifacts'])
})

test('freezing onto a file fails by name and keeps the file', async (t) => {
  const { root, output } = await candidate(t)
  const to = join(root, 'taken')
  writeFileSync(to, 'keep')
  await assert.rejects(freeze({ from: output, to }), /taken/)
  assert.ok(lstatSync(to).isFile())
  assert.equal(existsSync(join(output, 'manifest.json')), true)
})

test('freezing into the candidate itself is refused and leaves the candidate intact', async (t) => {
  const { output, manifest } = await candidate(t)
  await assert.rejects(freeze({ from: output, to: join(output, 'kept/artifacts') }), /inside the candidate/)
  assert.deepEqual(await verifyManifest(output), manifest)
})
