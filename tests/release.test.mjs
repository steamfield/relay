/**
 * Releases a small archive through a stand-in for npm, runs the release command as its own process,
 * and holds the rules of the workflow that has the right to publish.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { checkRelease } from '../scripts/release/check.mjs'
import { publishArchive } from '../scripts/release/publish.mjs'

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
    `npm printed something that isn't JSON: "E404"`,
  ],
  [
    'a success without an integrity',
    { code: 0, stdout: '', stderr: '' },
    `npm printed something that isn't JSON: ""`,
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

/** Runs a program with stand-ins, given as shell scripts by name, ahead of the real programs. */
function runWith(t, standIns, program, args, options = {}) {
  const bin = temporaryFolder(t)
  for (const [name, script] of Object.entries(standIns)) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${script}\n`)
    chmodSync(join(bin, name), 0o755)
  }
  const env = { ...process.env, ...options.env, PATH: bin + delimiter + process.env.PATH }
  const { status, stdout, stderr } = spawnSync(program, args, { encoding: 'utf8', ...options, env })
  return { status, stdout, stderr }
}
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

const readWorkflow = (name) => readFileSync(join(project, '.github/workflows', name), 'utf8')
const workflow = readWorkflow('release.yml')

const [beforeJobs, jobsText] = workflow.split(/^jobs:\n/m)

/** The text of each job, by name. */
const jobs = Object.fromEntries(
  jobsText.split(/^(?=  [\w-]+:$)/m).map((text) => [text.match(/^  ([\w-]+):/)[1], text]),
)

/** Returns the lines of shell under `run: |` in the step with this name. */
function scriptOf(name) {
  const step = workflow.slice(workflow.indexOf(`- name: ${name}\n`))
  return step.match(/run: \|\n((?: {10}.*\n)+)/)[1]
}

test('only the publish job can prove to npm who it is, and it only publishes', () => {
  assert.deepEqual(Object.keys(jobs), ['verify', 'build', 'publish', 'github-release'])
  assert.match(beforeJobs, /^permissions: \{\}$/m)
  assert.doesNotMatch(beforeJobs, /id-token|write/)
  assert.deepEqual(
    Object.keys(jobs).filter((name) => /id-token|write-all/.test(jobs[name])),
    ['publish'],
  )
  assert.deepEqual(jobs.publish.match(/run: .*/g), ['run: node scripts/release/cli.mjs publish release'])
})

test('each job waits for the one before it', () => {
  const needs = Object.entries(jobs).map(([name, text]) => [name, text.match(/^    needs: (.*)$/m)?.[1]])
  assert.deepEqual(needs, [
    ['verify', undefined],
    ['build', 'verify'],
    ['publish', 'build'],
    ['github-release', 'publish'],
  ])
})

test('every action in both workflows is pinned to a commit', () => {
  for (const text of [workflow, readWorkflow('library.yml')]) {
    const uses = text.match(/uses:.*/g)
    assert.deepEqual(
      uses.filter((line) => !/^uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(line)),
      [],
    )
  }
})

test('the release workflow keeps no credentials and puts no expression into a script', () => {
  assert.equal(
    workflow.match(/persist-credentials: false/g).length,
    workflow.match(/actions\/checkout@/g).length,
  )
  assert.doesNotMatch(workflow, /secrets\./)
  const expressions = workflow.match(/^.*\$\{\{.*$/gm).map((line) => line.trim())
  assert.deepEqual(expressions, [
    'group: release-${{ github.ref }}',
    ...Array(2).fill('GH_TOKEN: ${{ github.token }}'),
  ])
})

test('a commit is released only when main contains it', (t) => {
  const cwd = temporaryFolder(t)
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...args], { cwd })
  git('init', '-q')
  git('commit', '-q', '--allow-empty', '-m', 'Merged')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  const script = scriptOf('Check that the commit is on main')
  const run = () =>
    runWith(t, {}, 'bash', ['-eo', 'pipefail', '-c', script], { cwd, env: { GITHUB_REF_NAME: 'v1.2.3' } })
  assert.deepEqual(run(), { status: 0, stdout: '', stderr: '' })
  git('commit', '-q', '--allow-empty', '-m', 'Not merged')
  const stderr = 'v1.2.3 is not on main. Merge the commit, then tag it there.\n'
  assert.deepEqual(run(), { status: 1, stdout: '', stderr })
})

test('a commit is released only after the library workflow passed on it', (t) => {
  const script = scriptOf('Check that the tests passed on the commit')
  const env = { GITHUB_REPOSITORY: 'steamfield/relay' }
  const run = (gh) => runWith(t, { gh, git: 'echo abc' }, 'bash', ['-eo', 'pipefail', '-c', script], { env })
  const asksForCommit =
    'case "$*" in *library.yml/runs*head_sha=abc*status=success*) echo 1;; *) echo 0;; esac'
  assert.deepEqual(run(asksForCommit), { status: 0, stdout: '', stderr: '' })
  const stderr =
    'The Relay library workflow has not passed on this commit. Wait for it, then rerun this job.\n'
  assert.deepEqual(run('echo 0'), { status: 1, stdout: '', stderr })
  assert.notEqual(run('exit 1').status, 0)
})
