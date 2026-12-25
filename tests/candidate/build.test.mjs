/** Builds the real candidate twice. `npm run verify` runs this after the faster tests. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, hostname, tmpdir, userInfo } from 'node:os'
import { join, resolve } from 'node:path'
import { openCandidate } from '../../scripts/candidate/open.mjs'

const project = resolve(import.meta.dirname, '../..')
const planted = ['dist/planted-stale.js', '.qa/web/planted-stale.js'].map((name) => join(project, name))
let directory, candidate, first, second
const build = (output) =>
  execFileSync(process.execPath, ['scripts/candidate/cli.mjs', 'build', '--allow-dirty', '--output', output], {
    cwd: project,
    stdio: 'pipe',
  })

before(async () => {
  directory = mkdtempSync(join(tmpdir(), 'relay-candidate-test-'))
  for (const file of planted) {
    mkdirSync(join(file, '..'), { recursive: true })
    writeFileSync(file, 'planted stale file')
  }
  ;[first, second] = ['first', 'second'].map((name) => join(directory, name))
  build(first)
  build(second)
  candidate = await openCandidate(first)
  const unpacked = [['library', 'tar', ['-xzf', candidate.library, '-C']], ['extension', 'unzip', ['-q', candidate.extension, '-d']]]
  for (const [name, command, args] of unpacked) {
    mkdirSync(join(directory, name))
    execFileSync(command, [...args, join(directory, name)])
  }
})
after(async () => {
  for (const file of planted) rmSync(file, { force: true })
  await candidate?.close()
  if (directory) rmSync(directory, { recursive: true, force: true })
})

test('one commit builds the same candidate twice, including the relay command', () => {
  const names = readdirSync(first).sort()
  assert.deepEqual(names, [
    'AUTHOR-GUIDE.md',
    'manifest.json',
    'relay-diagrams-0.1.0.vsix',
    'relay-example-site.zip',
    'relay-web.zip',
    'steamfield-relay-0.1.0.tgz',
  ])
  assert.deepEqual(readdirSync(second).sort(), names)
  for (const name of names) assert.deepEqual(readFileSync(join(second, name)), readFileSync(join(first, name)), name)
  const command = join(directory, 'library/package/dist/cli/relay.js')
  assert.ok(readFileSync(command).length > 0, command)
})

test('the manifest records the lockfile of the relay command', () => {
  const { inputs } = JSON.parse(readFileSync(join(first, 'manifest.json'), 'utf8'))
  const lockfile = readFileSync(join(project, 'apps/cli/package-lock.json'))
  assert.equal(
    inputs.find(({ file }) => file === 'apps/cli/package-lock.json')?.sha256,
    createHash('sha256').update(lockfile).digest('hex'),
  )
})

test('no artifact carries local paths, private directories, source maps or stale files', () => {
  const roots = [first, candidate.web, candidate.site, join(directory, 'library'), join(directory, 'extension')]
  // A name such as `rr` or `prod`, as on a test host, is also a word in any bundle. Its paths are looked for below.
  const names = [userInfo().username, hostname()].filter((name) => name.length > 4)
  const identity = names.length ? new RegExp(`\\b(${names.map(RegExp.escape).join('|')})\\b`, 'i') : /(?!)/
  const found = []
  for (const root of roots) {
    const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    assert.ok(files.length > 3, root)
    for (const file of files) {
      // Archives are compressed, so their contents are read from the unpacked copies instead.
      if (/\.(zip|tgz|vsix)$/.test(file.name)) continue
      const text = readFileSync(join(file.parentPath, file.name), 'utf8')
      if (/\.[cm]?js$/.test(file.name))
        assert.doesNotMatch(text, /pieOuterCircle|@mermaid-js\/mermaid-base/, file.name)
      const problem =
        file.name.endsWith('.map') ||
        /sourceMappingURL=|planted stale file|(^|[\s"'`(/])(experiments|mocks|evidence)\//.test(text) ||
        // Licenses and a package's author name people, one of whom may be running the build.
        (!['LICENSE', 'THIRD-PARTY-NOTICES.txt'].includes(file.name) && identity.test(text.replace(/^ *"author": ".*",?$/m, ''))) ||
        [project, homedir(), tmpdir()].some((path) => text.includes(path))
      if (problem) found.push(join(file.parentPath, file.name))
    }
  }
  assert.deepEqual(found, [])
})

test('every artifact that bundles dependencies carries their notices', () => {
  const notices = [
    join(candidate.web, 'THIRD-PARTY-NOTICES.txt'),
    join(candidate.site, 'THIRD-PARTY-NOTICES.txt'),
    join(directory, 'library/package/THIRD-PARTY-NOTICES.txt'),
    join(directory, 'extension/extension/THIRD-PARTY-NOTICES.txt'),
  ]
  for (const path of notices) {
    const text = readFileSync(path, 'utf8')
    assert.match(text, /elkjs 0\.12\.2[\s\S]*Eclipse Public License/, path)
    assert.ok(text.includes(readFileSync(join(project, 'LICENSE'), 'utf8').trim()), path + ' has no license for Relay')
  }
})
