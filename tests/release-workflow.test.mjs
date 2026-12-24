/** Holds the rules of the workflow that has the right to publish to npm. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runWith } from './stand-ins.mjs'

const project = join(import.meta.dirname, '..')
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

test('each job has only the permissions it needs, and npm accepts only the protected environment', () => {
  const permissions = Object.entries(jobs).map(([name, text]) => [
    name,
    text.match(/^    permissions:\n((?: {6}.*\n)+)/m)[1].trim().split(/\n\s*/),
  ])
  assert.deepEqual(Object.fromEntries(permissions), {
    verify: ['contents: read', 'actions: read'],
    build: ['contents: read'],
    publish: ['contents: read', 'id-token: write'],
    'github-release': ['contents: write'],
  })
  assert.match(jobs.publish, /^    environment: npm$/m)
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
  const cwd = mkdtempSync(join(tmpdir(), 'relay-workflow-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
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
    'case "$*" in *library.yml/runs*head_sha=abc*branch=main*event=push*status=success*) echo 1;; *) echo 0;; esac'
  assert.deepEqual(run(asksForCommit), { status: 0, stdout: '', stderr: '' })
  const stderr =
    'The Relay library workflow has not passed on this commit. Wait for it, then rerun this job.\n'
  assert.deepEqual(run('echo 0'), { status: 1, stdout: '', stderr })
  assert.notEqual(run('exit 1').status, 0)
})

for (const [name, tag, exists, prerelease] of [
  ['a new version', 'v1.2.3', false, false],
  ['a release an earlier run left as a draft', 'v1.2.3', true, false],
  ['a release candidate', 'v1.2.3-rc.1', false, true],
])
  test(`${name} is released on GitHub only once its archive is attached`, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), 'relay-workflow-'))
    t.after(() => rmSync(cwd, { recursive: true, force: true }))
    mkdirSync(join(cwd, 'release'))
    writeFileSync(join(cwd, 'release/relay.tgz'), '')
    const script = scriptOf('Create the GitHub release, or finish the one an earlier run started')
    const standIns = {
      gh: `echo "$*" >> calls\nif [ "$2" = view ]; then exit ${exists ? 0 : 1}; fi`,
      node: 'echo "Notes from $*"',
    }
    const run = runWith(t, standIns, 'bash', ['-eo', 'pipefail', '-c', script], {
      cwd,
      env: { GITHUB_REF_NAME: tag },
    })
    assert.deepEqual(run, { status: 0, stdout: '', stderr: '' })
    assert.equal(readFileSync(join(cwd, 'notes.md'), 'utf8'), `Notes from scripts/release/cli.mjs notes ${tag}\n`)
    const create = `release create ${tag} --verify-tag --draft --title ${tag} --notes-file notes.md`
    assert.deepEqual(readFileSync(join(cwd, 'calls'), 'utf8').trim().split('\n'), [
      `release view ${tag}`,
      ...(exists ? [] : [create]),
      `release upload ${tag} release/relay.tgz --clobber`,
      `release edit ${tag} --draft=false --prerelease=${prerelease} --notes-file notes.md`,
    ])
  })
