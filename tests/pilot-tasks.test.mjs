import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { compile, outcome } from '../dist/core/index.js'
import { score } from '../pilot/tasks/score.mjs'

const project = resolve(import.meta.dirname, '..')
const read = (file) => readFileSync(join(project, file), 'utf8')
const emptySheet = read('pilot/tasks/results.csv')
const columns = emptySheet.trim().split(',')
const CANDIDATE = '0123456789ab'
const five = [1, 2, 3, 4, 5]

/** Builds a results file from rows that name only the cells a case cares about. */
const sheet = (rows) =>
  emptySheet + rows.map((row) => columns.map((name) => row[name] ?? '').join(',') + '\n').join('')

const trial = (cohort, participant, task, story, rest = {}) => ({
  candidate: CANDIDATE,
  cohort,
  participant,
  task,
  story,
  width: 1120,
  outcome: 'pass',
  ...rest,
})
const panel = (cohort, prefix, task, story, rest) =>
  five.map((number) => trial(cohort, `${prefix}-${number}`, task, story, rest))
const once = (cohort, participant, task, stories) => stories.map((story) => trial(cohort, participant, task, story))

const firstPaste = () => panel('authors', 'author', 'R5', 'checkout', { seconds: 12 })
const ballots = (story, width, ranks = {}) =>
  panel('authors', 'author', 'R1', story, {
    width,
    outcome: '',
    rank_relay: 1,
    rank_mermaid: 3,
    rank_beautiful: 2,
    ...ranks,
  })
const toolOrder = ['relay', 'mermaid', 'cinegram']
const recovery = (story, method, seconds) =>
  five.map((number, index) =>
    trial('readers', `reader-${number}`, 'recovery', story, {
      method,
      variant: `${story}-${((number + toolOrder.indexOf(method)) % 3) + 1}`,
      familiarity: 'none',
      seconds: seconds[index],
    }),
  )
const recoveryRound = (story) => [
  ...recovery(story, 'relay', [10, 11, 12, 13, 14]),
  ...recovery(story, 'mermaid', [20, 21, 22, 23, 24]),
  ...recovery(story, 'cinegram', [11, 12, 13, 14, 15]),
]

const completePilot = () => [
  ...['checkout', 'rr', 'billing'].flatMap((story) => [...ballots(story, 360), ...ballots(story, 1120)]),
  ...firstPaste(),
  ...panel('authors', 'author', 'R2', 'checkout', { seconds: 400 }),
  ...once('authors', 'author-1', 'R2-fanout', ['upload']),
  ...once('authors', 'author-2', 'R4', ['markdown', 'html']),
  ...once('authors', 'author-3', 'R5-hosts', ['mixed', 'held', 'resume', 'shop']),
  ...['rr', 'foreman'].flatMap((story) => panel('readers', 'reader', 'R3', story, { seconds: 30 })),
  ...['rr', 'foreman'].flatMap(recoveryRound),
  ...panel('navigators', 'navigator', 'R6', 'shop', { seconds: 70 }),
  ...once('reviewers', 'reviewer-1', 'R6-check', [
    'keyboard',
    'reduced-motion',
    'sibling-jump',
    'exact-return',
    'no-hidden-work',
  ]),
]

/** Returns the report line for one criterion, which must exist exactly once. */
function lineFor(rows, name) {
  const lines = score(sheet(rows)).split('\n').filter((line) => line.includes(name))
  assert.equal(lines.length, 1, `${name}: ${lines.join('\n')}`)
  return lines[0].replace(/\s+/g, ' ')
}

const change = (rows, index, cells) => rows.map((row, i) => (i === index ? { ...row, ...cells } : row))
const failed = { outcome: 'fail', reason: 'wrong answer' }

test('an empty sheet leaves all forty criteria incomplete and the pilot open', () => {
  const report = score(emptySheet)
  assert.equal(report.match(/^incomplete /gm).length, 40)
  assert.doesNotMatch(report, /^(met|missed) /m)
  assert.match(report, /The pilot stays open: 0 of 40 criteria are met\./)
})

test('a complete pilot that reaches every threshold is met throughout', () => {
  const report = score(sheet(completePilot()))
  assert.equal(report.match(/^met /gm).length, 40)
  assert.match(report, /^Candidate 0123456789ab$/m)
  assert.match(report, /All 40 criteria are met\./)
})

for (const [task, limit, rows] of [
  ['R5 checkout', 30, firstPaste()],
  ['R2 checkout', 600, panel('authors', 'author', 'R2', 'checkout', { seconds: 60 })],
  ['R3 rr', 45, panel('readers', 'reader', 'R3', 'rr', { seconds: 20 })],
  ['R6 shop', 90, panel('navigators', 'navigator', 'R6', 'shop', { seconds: 60 })],
]) {
  test(`${task} needs four of five within ${limit} seconds`, () => {
    const four = change(change(rows, 0, failed), 1, { seconds: limit })
    assert.match(lineFor(four, `${task}:`), /^met .*\[4 passed, 5 of 5 recorded, 4 needed\]/)
    const three = change(four, 1, { seconds: limit + 0.1 })
    assert.match(lineFor(three, `${task}:`), /^missed .*\[3 passed, 5 of 5 recorded, 4 needed\]/)
  })
}

test('a criterion with a missing person is incomplete even when four have passed', () => {
  assert.match(lineFor(firstPaste().slice(0, 4), 'R5 checkout:'), /^incomplete .*\[4 passed, 4 of 5 recorded/)
})

test('one failed single-person check is missed', () => {
  const rows = change(once('authors', 'author-2', 'R4', ['markdown', 'html']), 1, failed)
  assert.match(lineFor(rows, 'R4 markdown:'), /^met /)
  assert.match(lineFor(rows, 'R4 html:'), /^missed /)
})

test('a tie counts for neither tool and is reported', () => {
  const tied = { rank_mermaid: 1, rank_beautiful: 1 }
  const oneTie = change(ballots('rr', 360), 0, tied)
  assert.match(lineFor(oneTie, 'R1 rr at 360 px: Relay over stock Mermaid'), /^met .*\[4 prefer Relay, 1 tied/)
  const twoTies = change(oneTie, 1, tied)
  assert.match(lineFor(twoTies, 'R1 rr at 360 px: Relay over stock Mermaid'), /^missed .*\[3 prefer Relay, 2 tied/)
  assert.match(lineFor(twoTies, 'R1 rr at 360 px: Relay over Beautiful Mermaid'), /^met .*\[3 prefer Relay, 2 tied/)
  const threeTies = change(twoTies, 2, tied)
  assert.match(lineFor(threeTies, 'R1 rr at 360 px: Relay over Beautiful Mermaid'), /^missed .*\[2 prefer Relay, 3 tied/)
})

test('a strong width does not rescue a weak one', () => {
  const rows = [...ballots('billing', 360, { rank_relay: 3, rank_mermaid: 1 }), ...ballots('billing', 1120)]
  assert.match(lineFor(rows, 'R1 billing at 360 px: Relay over stock Mermaid'), /^missed /)
  assert.match(lineFor(rows, 'R1 billing at 1120 px: Relay over stock Mermaid'), /^met /)
})

test('a legibility complaint is a miss only when a second author repeats it', () => {
  const twiceByOne = change(change(completePilot(), 0, { complaint: 'small text' }), 5, { complaint: 'small text' })
  assert.match(lineFor(twiceByOne, 'R1 legibility'), /^met .*0 repeated/)
  const byTwo = change(twiceByOne, 1, { complaint: 'Small text' })
  assert.match(lineFor(byTwo, 'R1 legibility'), /^missed .*1 repeated \(small text\)/)
})

test('a recovery timeout is a failure and enters the median as 45 seconds', () => {
  const timeout = { outcome: 'timeout', seconds: '', reason: 'gave up' }
  const relay = [0, 1, 2].reduce((rows, index) => change(rows, index, timeout), recovery('rr', 'relay', [1, 1, 1, 1, 1]))
  const rows = [...relay, ...recovery('rr', 'mermaid', [50, 50, 50, 20, 20])]
  assert.match(lineFor(rows, 'recovery rr: event found'), /^missed .*\[2 passed/)
  assert.match(lineFor(rows, 'recovery rr: median time at most 75% of stock Mermaid'), /^missed .*\[45 s against 45 s/)
})

test('waiting a whole cycle is a correct answer but not a recovery', () => {
  const waited = { outcome: 'waited', reason: 'let it replay' }
  const rows = change(change(recoveryRound('rr'), 0, waited), 1, waited)
  assert.match(lineFor(rows, 'recovery rr: event found'), /^missed .*\[3 passed/)
  assert.match(lineFor(rows, 'recovery rr: no fewer correct answers than stock Mermaid'), /^met .*\[5 against 5/)
})

test('one fewer correct answer than another tool is a miss', () => {
  const rows = change(recoveryRound('foreman'), 0, failed)
  assert.match(lineFor(rows, 'recovery foreman: event found'), /^met /)
  assert.match(lineFor(rows, 'recovery foreman: no fewer correct answers than Cinegram'), /^missed .*\[4 against 5/)
})

test('median limits include their exact boundary and nothing above it', () => {
  const relay = (seconds) => recovery('rr', 'relay', Array(5).fill(seconds))
  const mermaid = recovery('rr', 'mermaid', Array(5).fill(20.4))
  const cinegram = recovery('rr', 'cinegram', Array(5).fill(14))
  assert.match(lineFor([...relay(15.3), ...mermaid], 'recovery rr: median time at most 75% of stock Mermaid'), /^met /)
  assert.match(lineFor([...relay(15.4), ...mermaid], 'recovery rr: median time at most 75% of stock Mermaid'), /^missed /)
  assert.match(lineFor([...relay(15.4), ...cinegram], 'recovery rr: median time at most 110% of Cinegram'), /^met /)
  assert.match(lineFor([...relay(15.5), ...cinegram], 'recovery rr: median time at most 110% of Cinegram'), /^missed /)
})

test('an excluded trial is listed but changes no count or median', () => {
  const excluded = trial('readers', 'reader-6', 'recovery', 'rr', {
    method: 'relay',
    variant: 'rr-1',
    seconds: 44,
    familiarity: 'some',
    excluded: 'familiar',
  })
  const rows = [excluded, ...recoveryRound('rr')]
  assert.match(lineFor(rows, 'recovery rr: median time at most 75% of stock Mermaid'), /^met .*\[12 s against 22 s, 5 and 5 of 5 recorded\]/)
  assert.match(lineFor(rows, 'recovery rr: event found'), /\[5 passed, 5 of 5 recorded/)
  const report = score(sheet(rows))
  assert.match(report, /Excluded trials, not counted above: 1\n {2}row 2 {2}reader-6 {2}recovery rr 1120 px relay rr-1 {2}familiar: pass at 44 s\n/)
})

test('an excluded trial leaves its criterion incomplete until someone replaces it', () => {
  const exposed = change(firstPaste(), 2, { excluded: 'exposed' })
  assert.match(lineFor(exposed, 'R5 checkout:'), /^incomplete .*\[4 passed, 4 of 5/)
  const replaced = [...exposed, trial('authors', 'author-6', 'R5', 'checkout', { seconds: 9 })]
  assert.match(lineFor(replaced, 'R5 checkout:'), /^met .*\[5 passed, 5 of 5/)
})

test('rehearsals of every task never satisfy a criterion', () => {
  const rehearsed = completePilot().map((row) => ({
    ...row,
    cohort: 'rehearsal',
    participant: `agent-${row.participant.split('-')[1]}`,
  }))
  const report = score(sheet(rehearsed))
  assert.equal(report.match(/^incomplete /gm).length, 40)
  assert.match(report, new RegExp(`Rehearsal rows, never counted: ${rehearsed.length}\n`))
})

for (const [problem, cells, message] of [
  ['an unknown task', { task: 'R7' }, /Row 3: unknown task "R7"\. Use one of: R1, /],
  ['an inherited property as a task', { task: 'constructor' }, /Row 3: unknown task "constructor"/],
  ['a missing participant', { participant: '' }, /Row 3: participant is missing/],
  ['a name instead of an ID', { participant: 'Sam' }, /Row 3: participant "Sam" must be author- and a number/],
  ['a time that is not a number', { seconds: '12s' }, /Row 3: seconds "12s" is not a number/],
  ['a timed pass with no time', { seconds: '' }, /Row 3: seconds is missing/],
  ['a different candidate', { candidate: 'ba9876543210' }, /Row 3: candidate ba9876543210 differs from 0123456789ab/],
  ['a malformed candidate', { candidate: 'latest' }, /Row 3: candidate "latest" is not a candidate ID/],
  ['an unknown cohort', { cohort: 'friends' }, /Row 3: unknown cohort "friends"/],
  ['a cohort doing another group’s task', { cohort: 'readers', participant: 'reader-2' }, /Row 3: R5 is for authors, not readers/],
  ['an unknown story', { story: 'billing' }, /Row 3: unknown story "billing" for R5/],
  ['a missing width', { width: '' }, /Row 3: width "" must be a whole number/],
  ['an unknown outcome', { outcome: 'waited' }, /Row 3: unknown outcome "waited" for R5/],
  ['a failure with no reason', { outcome: 'fail' }, /Row 3: outcome fail needs a reason/],
  ['a failure excused as an exclusion', { excluded: 'too slow' }, /Row 3: unknown exclusion "too slow"/],
  ['a repeated trial', { participant: 'author-1', seconds: 5 }, /Row 3: duplicates row 2, author-1 on R5 checkout/],
]) {
  test(`${problem} is refused by row number`, () => {
    assert.throws(() => score(sheet(change(firstPaste(), 1, cells))), message)
  })
}

test('ballots refuse a missing rank and a width outside the protocol', () => {
  assert.throws(() => score(sheet(change(ballots('rr', 360), 1, { rank_mermaid: '' }))), /Row 3: rank_mermaid "" must be 1, 2 or 3/)
  assert.throws(() => score(sheet(change(ballots('rr', 360), 1, { width: 720 }))), /Row 3: width "720" must be 360 or 1120/)
})

test('recovery rows refuse an unknown tool and a missing variant', () => {
  const rows = recovery('rr', 'relay', five)
  assert.throws(() => score(sheet(change(rows, 1, { method: 'visio' }))), /Row 3: unknown method "visio"/)
  assert.throws(() => score(sheet(change(rows, 1, { variant: '' }))), /Row 3: unknown variant "" for rr/)
})

test('recovery rows refuse a trial that breaks the matched design', () => {
  const [relay, mermaid] = [recovery('rr', 'relay', five)[0], recovery('rr', 'mermaid', five)[0]]
  const scoreWith = (cells) => () => score(sheet([relay, { ...mermaid, ...cells }]))
  assert.doesNotThrow(scoreWith({}))
  assert.throws(scoreWith({ variant: 'foreman-1' }), /Row 3: unknown variant "foreman-1" for rr\. Use one of: rr-1, rr-2, rr-3/)
  assert.throws(scoreWith({ variant: relay.variant }), /Row 3: reader-1 already saw rr-2 in row 2/)
  assert.throws(scoreWith({ width: 360 }), /Row 3: width 360 differs from 1120 in row 2/)
  assert.throws(scoreWith({ familiarity: '' }), /Row 3: unknown familiarity ""/)
  assert.doesNotThrow(scoreWith({ width: 360, excluded: 'unmatched' }))
})

test('a trial shown the wrong page is listed as excluded and the rest is still scored', () => {
  const [relay, mermaid] = [recovery('rr', 'relay', five), recovery('rr', 'mermaid', five)[0]]
  const report = score(sheet([...relay, { ...mermaid, variant: relay[0].variant, excluded: 'unmatched' }]))
  assert.match(report, /Excluded trials, not counted above: 1\n {2}row 7 {2}reader-1 {2}recovery rr 1120 px mermaid rr-2 {2}unmatched: pass at 1 s\n/)
  assert.match(report, /^met .*recovery rr: event found.*\[5 passed, 5 of 5/m)
})

test('a story shown by mistake cannot be used again for a counted trial', () => {
  const [relay, mermaid] = [recovery('rr', 'relay', five)[0], recovery('rr', 'mermaid', five)[0]]
  const rows = [{ ...mermaid, variant: relay.variant, excluded: 'unmatched' }, relay]
  assert.throws(() => score(sheet(rows)), /Row 3: reader-1 already saw rr-2 in row 2/)
})

test('a ballot stopped before it began needs no ranks', () => {
  const stopped = { rank_relay: '', rank_mermaid: '', rank_beautiful: '', excluded: 'unmatched' }
  assert.match(score(sheet(change(ballots('rr', 360), 0, stopped))), /R1 rr 360 px {2}unmatched: not run/)
})

test('a trial stopped before it began needs no result, but only as unmatched', () => {
  const stopped = { ...recovery('rr', 'relay', five)[0], outcome: '', seconds: '' }
  assert.match(score(sheet([{ ...stopped, excluded: 'unmatched' }])), /recovery rr 1120 px relay rr-2 {2}unmatched: not run/)
  assert.throws(() => score(sheet([{ ...stopped, excluded: 'familiar' }])), /Row 2: unknown outcome ""/)
})

test('a failure cannot be excused as a prerequisite', () => {
  const rows = change(recovery('rr', 'relay', five), 0, { ...failed, excluded: 'prerequisite' })
  assert.throws(() => score(sheet(rows)), /Row 2: recovery never comes before another task/)
})

test('a needed first paste cannot be left out as a prerequisite', () => {
  const recruits = [6, 7].map((n) => trial('authors', `author-${n}`, 'R5', 'checkout', { seconds: 9 }))
  const hidden = firstPaste().map((row, i) => (i < 2 ? { ...row, ...failed, excluded: 'prerequisite' } : row))
  assert.throws(() => score(sheet([...hidden, ...recruits])), /Row 2: R5 checkout did not have 5 counted trials yet/)
})

test('a rehearsed prerequisite does not wait for real results', () => {
  const rehearsed = trial('rehearsal', 'agent-1', 'R5', 'checkout', { seconds: 9, excluded: 'prerequisite' })
  assert.match(score(sheet([rehearsed])), /Rehearsal rows, never counted: 1\n/)
})

test('a replacement can repeat the tasks that come first without adding to their count', () => {
  const again = { excluded: 'prerequisite', seconds: 10 }
  const authors = [
    ...firstPaste(),
    ...change(panel('authors', 'author', 'R2', 'checkout', { seconds: 400 }), 0, { excluded: 'exposed' }),
    trial('authors', 'author-6', 'R5', 'checkout', again),
    trial('authors', 'author-6', 'R2', 'checkout', { seconds: 300 }),
  ]
  for (const task of ['R5', 'R2']) assert.match(lineFor(authors, `${task} checkout:`), /^met .*\[5 passed, 5 of 5/)

  const relay = change(recovery('rr', 'relay', five), 0, { excluded: 'familiar' })
  const readers = [
    ...panel('readers', 'reader', 'R3', 'rr', { seconds: 30 }),
    ...relay,
    trial('readers', 'reader-6', 'R3', 'rr', again),
    { ...relay[0], participant: 'reader-6', excluded: '' },
  ]
  assert.match(lineFor(readers, 'R3 rr:'), /^met .*\[5 passed, 5 of 5/)
  assert.match(lineFor(readers, 'recovery rr: event found'), /^met .*\[5 passed, 5 of 5/)
})

test('a second attempt cannot replace a counted one, even on another width or variant', () => {
  const reader = (story, rest) => trial('readers', 'reader-1', 'R3', story, { seconds: 20, ...rest })
  assert.throws(() => score(sheet([reader('rr'), reader('rr', { width: 360 })])), /Row 3: duplicates row 2/)
  const [first] = recovery('rr', 'relay', five)
  assert.throws(() => score(sheet([first, { ...first, variant: 'rr-3' }])), /Row 3: duplicates row 2/)
})

test('a sixth counted person is refused', () => {
  const rows = [...firstPaste(), trial('authors', 'author-6', 'R5', 'checkout', { seconds: 5 })]
  assert.throws(() => score(sheet(rows)), /Row 7: R5 checkout already has 5 counted/)
})

test('every problem in the file is reported at once', () => {
  const rows = change(change(firstPaste(), 1, { task: 'R7' }), 3, { seconds: 'fast' })
  assert.throws(() => score(sheet(rows)), /Row 3: unknown task "R7".*\nRow 5: seconds "fast"/)
})

test('a sheet saved by a spreadsheet keeps quoted notes, blank rows and row numbers', () => {
  const saved = '\uFEFF' + sheet(firstPaste()).replace('author-1,R5,checkout,1120,,,pass,12,,,,,,,,,,', 'author-1,R5,checkout,1120,,,pass,12,,,,,,,,,"typed ""graph"", then pasted",')
  assert.match(saved, /then pasted/)
  const blankRow = ','.repeat(columns.length - 1)
  const text = saved.replace(/\n/, `\n${blankRow}\n`).replaceAll('\n', '\r\n')
  assert.match(score(text), /met +R5 checkout/)
  assert.throws(() => score(text.replace('author-5', '')), /^Error: Row 7: participant is missing/)
})

test('a changed header, a stray comma and an open quote are named by row', () => {
  assert.throws(() => score(emptySheet.replace('seconds', 'time')), /Row 1: the header must be candidate,cohort/)
  const [row] = firstPaste()
  assert.throws(() => score(sheet([{ ...row, answer: 'yes, quickly' }])), /Row 2: found 21 cells, expected 20/)
  assert.throws(() => score(sheet([{ ...row, answer: '"yes' }])), /Row 2: a quote is never closed/)
})

test('the command prints the report, and names the file and row when it cannot score', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'pilot-results-'))
  t.after(() => rmSync(directory, { recursive: true }))
  const run = (...args) =>
    spawnSync(process.execPath, [join(project, 'pilot/tasks/score.mjs'), ...args], { cwd: directory, encoding: 'utf8' })

  writeFileSync(join(directory, 'results.csv'), sheet(firstPaste()))
  const scored = run('results.csv')
  assert.deepEqual([scored.status, scored.stderr], [0, ''])
  assert.equal(scored.stdout, score(sheet(firstPaste())))

  writeFileSync(join(directory, 'broken.csv'), sheet(change(firstPaste(), 0, { task: 'R9' })))
  const broken = run('broken.csv')
  assert.deepEqual([broken.status, broken.stdout], [1, ''])
  assert.match(broken.stderr, /^broken\.csv was not scored\.\nRow 2: unknown task "R9"/)

  const missing = run('nowhere.csv')
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /^nowhere\.csv was not scored\.\nENOENT/)

  const unnamed = run()
  assert.equal(unnamed.status, 1)
  assert.match(unnamed.stderr, /^Usage: /)
})

/** Returns the text under each participant sheet heading, up to the next heading of the same or a higher level. */
function participantSheets(file) {
  const sections = read(`pilot/tasks/${file}.md`).split(/^(?=#{1,3} )/m)
  return sections.filter((section) => /^#+ Participant sheet/.test(section))
}
const graphs = (text) => [...text.matchAll(/^```mermaid\n([\s\S]*?)^```$/gm)].map(([, graph]) => graph)

test('every task has a participant sheet that gives away no answer', () => {
  const answers = /pending charges|retry worker|one minute|close order|m1-linux|m4-mini|site-commands|on the laptop|answers\.md|%%@(step|state|owner)/i
  for (const file of ['r1', 'first-paste', 'r2', 'r3', 'recovery', 'r4', 'r5', 'r6']) {
    const sheets = participantSheets(file)
    assert.ok(sheets.length, file)
    for (const text of sheets) assert.doesNotMatch(text, answers, file)
  }
})

test('the sheets for blind comparisons name no tool', () => {
  for (const file of ['r1', 'recovery'])
    for (const text of participantSheets(file)) assert.doesNotMatch(text, /relay|mermaid|cinegram/i, file)
})

test('the first paste is a plain graph that compiles without a story', async () => {
  const [graph, ...others] = graphs(read('pilot/tasks/first-paste.md'))
  assert.equal(others.length, 0)
  assert.doesNotMatch(graph, /%%/)
  const compiled = await compile(graph)
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics))
})

test('the model answers for the authoring tasks compile and reach the outcomes the key asks for', async () => {
  const [edited, fanout] = graphs(read('pilot/moderator/answers.md'))
  const statesAfter = async (source, step) => {
    const compiled = await compile(source)
    assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics))
    const { facts, outcomes } = outcome(compiled.value, step).value
    return {
      states: Object.fromEntries(Object.entries(facts).map(([id, { state }]) => [id, state])),
      messages: outcomes.map(({ from, to, tone }) => `${from} to ${to}${tone === 'blocked' ? ' refused' : ''}`),
    }
  }
  assert.doesNotMatch(edited, /order store/i)
  assert.deepEqual(await statesAfter(edited, 'refused'), {
    states: { app: 'idle', api: 'waiting', jobs: 'idle' },
    messages: ['api to jobs refused'],
  })
  assert.deepEqual((await statesAfter(edited, 'retry')).messages, ['api to jobs'])
  assert.deepEqual(await statesAfter(edited, 'saved'), {
    states: { app: 'idle', api: 'done', jobs: 'done' },
    messages: ['jobs to api'],
  })
  assert.deepEqual((await statesAfter(fanout, 'share')).messages, ['upload to thumbs', 'upload to scan', 'upload to search'])
  assert.deepEqual((await statesAfter(fanout, 'finish')).states, {
    upload: 'idle',
    thumbs: 'done',
    scan: 'failed',
    search: 'done',
  })
})
