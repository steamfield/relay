/**
 * Releases a small archive through a stand-in for npm, and runs the release command as its own process.
 * `release-workflow.test.mjs` holds the rules of the workflow that runs it.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkRelease } from '../scripts/release/check.mjs'
import { publishArchive } from '../scripts/release/publish.mjs'
import { runWith } from './stand-ins.mjs'

const project = join(import.meta.dirname, '..')
const spec = '@steamfield/relay@1.2.3'
const packedBytes = 'the archive that was tested'
const integrityOf = (bytes) => 'sha512-' + createHash('sha512').update(bytes).digest('base64')
const packedIntegrity = integrityOf(packedBytes)

function temporaryFolder(t) {
  const folder = mkdtempSync(join(tmpdir(), 'relay-release-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return folder
}

/** Writes a folder like the one `pack` writes. `change` edits its record. */
function releaseFolder(t, change = {}) {
  const folder = temporaryFolder(t)
  const sha256 = createHash('sha256').update(packedBytes).digest('hex')
  const record = {
    name: '@steamfield/relay',
    version: '1.2.3',
    filename: 'relay.tgz',
    integrity: packedIntegrity,
    sha256,
  }
  writeFileSync(join(folder, 'relay.tgz'), packedBytes)
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ ...record, ...change }))
  return folder
}

const shows = (integrity) => ({ code: 0, stdout: JSON.stringify(integrity), stderr: '' })
const fails = (code, summary) => ({
  code: 1,
  stdout: JSON.stringify({ error: { code, summary } }),
  stderr: '',
})
const notThere = fails('E404', 'No match found for version 1.2.3')
const offline = fails('ECONNREFUSED', 'connect ECONNREFUSED')

/** Answers each `npm view` with the next answer and repeats the last. Records publishes and waits. */
function registry(answers, { publishCode = 0 } = {}) {
  const calls = { views: 0, publishes: [], waited: 0 }
  const npm = async (args, options) => {
    if (args[0] === 'publish') {
      calls.publishes.push({ args, options })
      return { code: publishCode, stdout: '', stderr: '' }
    }
    assert.deepEqual(args, ['view', args[1], 'dist.integrity', '--json'])
    return answers[Math.min(calls.views++, answers.length - 1)]
  }
  const wait = async (milliseconds) => void (calls.waited += milliseconds)
  return { calls, npm, wait }
}

const changelog =
  '# Changelog\n\n## 1.2.3\n\nPhones fit.\n\n### Fixed\n\n- A link.\n\n## 1.2.2\n\n## 1.2.2-rc.1\n\nTry it.\n'

test('a release has the notes under its own heading', () => {
  assert.deepEqual(checkRelease({ tag: 'v1.2.3', version: '1.2.3', changelog }), {
    ok: true,
    notes: 'Phones fit.\n\n### Fixed\n\n- A link.',
  })
  assert.deepEqual(checkRelease({ tag: 'v1.2.2-rc.1', version: '1.2.2-rc.1', changelog }), {
    ok: true,
    notes: 'Try it.',
  })
})

for (const [problem, tag, version, message] of [
  [
    'a tag without v',
    '1.2.3',
    '1.2.3',
    'The tag is "1.2.3", but package.json has 1.2.3. Tag it v1.2.3, or change the version.',
  ],
  [
    'a tag for another version',
    'v1.2.4',
    '1.2.3',
    'The tag is "v1.2.4", but package.json has 1.2.3. Tag it v1.2.3, or change the version.',
  ],
  [
    'a version that is not semver',
    'v1.2',
    '1.2',
    'package.json has version "1.2". Change it to the form 1.2.3 or 1.2.3-rc.1.',
  ],
  [
    'a prerelease that would become latest',
    'v1.2.3-beta.1',
    '1.2.3-beta.1',
    'package.json has version "1.2.3-beta.1". Change it to the form 1.2.3 or 1.2.3-rc.1.',
  ],
  [
    'a version the changelog lacks',
    'v1.2.0',
    '1.2.0',
    'CHANGELOG.md has no "## 1.2.0" heading. Add one with what changed.',
  ],
  [
    'an empty changelog section',
    'v1.2.2',
    '1.2.2',
    'CHANGELOG.md has nothing under "## 1.2.2". Write what changed.',
  ],
])
  test(`${problem} is refused`, () =>
    assert.deepEqual(checkRelease({ tag, version, changelog }), { ok: false, message }))

for (const [version, tag] of [
  ['1.2.3', 'latest'],
  ['1.2.3-rc.1', 'rc'],
])
  test(`version ${version} is published once under the tag ${tag}, with npm at the terminal`, async (t) => {
    const folder = releaseFolder(t, { version })
    const { calls, npm, wait } = registry([notThere, notThere, shows(packedIntegrity)])
    assert.deepEqual(await publishArchive({ folder, npm, wait }), {
      spec: `@steamfield/relay@${version}`,
      outcome: 'published',
    })
    const args = ['publish', join(folder, 'relay.tgz'), '--access', 'public', '--tag', tag]
    assert.deepEqual(calls, { views: 3, publishes: [{ args, options: { terminal: true } }], waited: 15_000 })
  })

test('a version npm already has with the same archive is left alone', async (t) => {
  const { calls, npm, wait } = registry([shows(packedIntegrity)])
  assert.deepEqual(await publishArchive({ folder: releaseFolder(t), npm, wait }), {
    spec,
    outcome: 'already-published',
  })
  assert.deepEqual(calls, { views: 1, publishes: [], waited: 0 })
})

test('a version npm has with a different archive is an error', async (t) => {
  const { calls, npm, wait } = registry([shows(integrityOf('something else'))])
  await assert.rejects(publishArchive({ folder: releaseFolder(t), npm, wait }), {
    message: `npm has a different archive for ${spec} and never replaces one. Release a new version.`,
  })
  assert.deepEqual(calls.publishes, [])
})

test('a different archive that shows up after publishing is an error', async (t) => {
  const { calls, npm, wait } = registry([notThere, shows(integrityOf('something else'))])
  await assert.rejects(publishArchive({ folder: releaseFolder(t), npm, wait }), {
    message: `npm has a different archive for ${spec} and never replaces one. Release a new version.`,
  })
  assert.equal(calls.publishes.length, 1)
})

test('a registry that recovers is asked again', async (t) => {
  const { calls, npm, wait } = registry([
    offline,
    fails('E503', 'Unavailable'),
    offline,
    offline,
    shows(packedIntegrity),
  ])
  assert.deepEqual(await publishArchive({ folder: releaseFolder(t), npm, wait }), {
    spec,
    outcome: 'already-published',
  })
  assert.deepEqual(calls, { views: 5, publishes: [], waited: 20_000 })
})

for (const [problem, answer, reason] of [
  ['a network error', offline, 'npm exited with 1: ECONNREFUSED, connect ECONNREFUSED'],
  [
    'text that only mentions E404',
    { code: 1, stdout: 'E404', stderr: 'E404' },
    `npm exited with 1 and printed something that isn't JSON: "E404"`,
  ],
  [
    'a success without an integrity',
    { code: 0, stdout: '', stderr: '' },
    `npm exited with 0 and printed something that isn't JSON: ""`,
  ],
  [
    'an npm that stops before it answers',
    { code: 1, stdout: '', stderr: 'npm error Invalid config\n' },
    `npm exited with 1 and printed something that isn't JSON: "npm error Invalid config"`,
  ],
])
  test(`${problem} never counts as a version npm doesn't have`, async (t) => {
    const { calls, npm, wait } = registry([answer])
    await assert.rejects(publishArchive({ folder: releaseFolder(t), npm, wait }), {
      message: `Cannot tell whether npm has ${spec}. Try again later. ${reason}`,
    })
    assert.deepEqual(calls, { views: 5, publishes: [], waited: 20_000 })
  })

test('an archive npm refuses is an error', async (t) => {
  const { npm, wait } = registry([notThere], { publishCode: 1 })
  await assert.rejects(publishArchive({ folder: releaseFolder(t), npm, wait }), {
    message: `npm publish failed for ${spec} with exit code 1. Fix what npm says above, then run this again.`,
  })
})

test('an archive npm accepted but does not show for five minutes is reported as unconfirmed', async (t) => {
  const { calls, npm, wait } = registry([notThere, notThere, offline])
  assert.deepEqual(await publishArchive({ folder: releaseFolder(t), npm, wait }), {
    spec,
    outcome: 'unconfirmed',
    problem: 'npm exited with 1: ECONNREFUSED, connect ECONNREFUSED',
  })
  assert.equal(calls.publishes.length, 1)
  assert.equal(calls.waited, 300_000)
})

for (const [problem, damage, message] of [
  [
    'an archive that changed after packing',
    (folder) => writeFileSync(join(folder, 'relay.tgz'), 'changed'),
    /relay\.tgz isn't the archive release\.json describes\. Download or pack the release again\.$/,
  ],
  [
    'a missing archive',
    (folder) => rmSync(join(folder, 'relay.tgz')),
    /^Cannot read .*relay\.tgz, which release\.json names\. Pack the release again\. ENOENT/,
  ],
  [
    'a missing record',
    (folder) => rmSync(join(folder, 'release.json')),
    /^Cannot read .*release\.json\. Use the folder that "cli\.mjs pack" wrote\. ENOENT/,
  ],
  [
    'a record that is not JSON',
    (folder) => writeFileSync(join(folder, 'release.json'), 'no'),
    /^Cannot read .*release\.json\. Use the folder/,
  ],
  [
    'a record without its hashes',
    (folder) =>
      writeFileSync(join(folder, 'release.json'), '{"name":"a","version":"1.2.3","filename":"relay.tgz"}'),
    /release\.json has no integrity, sha256\. Pack the release again\.$/,
  ],
])
  test(`${problem} is refused before npm is asked`, async (t) => {
    const folder = releaseFolder(t)
    damage(folder)
    const { calls, npm, wait } = registry([notThere])
    await assert.rejects(publishArchive({ folder, npm, wait }), { message })
    assert.deepEqual(calls, { views: 0, publishes: [], waited: 0 })
  })

for (const field of ['integrity', 'sha256'])
  test(`a record with another ${field} is refused before npm is asked`, async (t) => {
    const { calls, npm, wait } = registry([notThere])
    const folder = releaseFolder(t, { [field]: 'another' })
    const message = /isn't the archive release\.json describes/
    await assert.rejects(publishArchive({ folder, npm, wait }), { message })
    assert.deepEqual(calls, { views: 0, publishes: [], waited: 0 })
  })

const release = (t, args, standIns = {}) =>
  runWith(t, standIns, process.execPath, [join(project, 'scripts/release/cli.mjs'), ...args])

const { version: currentVersion } = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'))

test('pack writes the archive with a record of its bytes, and prints the hash', (t) => {
  const folder = join(temporaryFolder(t), 'new')
  const run = release(t, ['pack', folder])
  const filename = `steamfield-relay-${currentVersion}.tgz`
  assert.deepEqual(readdirSync(folder).sort(), ['release.json', filename])
  const bytes = readFileSync(join(folder, filename))
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  assert.deepEqual(run, { status: 0, stdout: `Packed ${filename}\nSHA-256 ${sha256}\n`, stderr: '' })
  assert.deepEqual(JSON.parse(readFileSync(join(folder, 'release.json'), 'utf8')), {
    name: '@steamfield/relay',
    version: currentVersion,
    filename,
    integrity: integrityOf(bytes),
    sha256,
  })
})

test("this repository's version has a changelog entry to release with", (t) => {
  const tag = `v${currentVersion}`
  assert.deepEqual(release(t, ['check', tag]), {
    status: 0,
    stdout: `${tag} matches package.json and CHANGELOG.md.\n`,
    stderr: '',
  })
  const notes = release(t, ['notes', tag])
  assert.equal(notes.status, 0)
  assert.ok(
    notes.stdout.trim() && readFileSync(join(project, 'CHANGELOG.md'), 'utf8').includes(notes.stdout.trim()),
  )
})

test('publish passes on what npm says and reports the version', (t) => {
  const folder = releaseFolder(t)
  const marker = join(folder, 'published')
  const npm = `if [ "$1" = publish ]; then echo "npm took $2"; touch '${marker}'; exit 0; fi
if [ -f '${marker}' ]; then echo '"${packedIntegrity}"'; else echo '${notThere.stdout}'; exit 1; fi`
  const stdout = `npm took ${join(folder, 'relay.tgz')}\nPublished ${spec}.\n`
  assert.deepEqual(release(t, ['publish', folder], { npm }), { status: 0, stdout, stderr: '' })
})

test('a release that cannot go on exits 1 with one message', (t) => {
  const wrongTag = `The tag is "v0", but package.json has ${currentVersion}. Tag it v${currentVersion}, or change the version.\n`
  assert.deepEqual(release(t, ['check', 'v0']), { status: 1, stdout: '', stderr: wrongTag })
  const usage = 'Usage: cli.mjs pack <folder> | check <tag> | notes <tag> | publish <folder>\n'
  for (const args of [[], ['publish'], ['toString', 'x']])
    assert.deepEqual(release(t, args), { status: 1, stdout: '', stderr: usage })
})
