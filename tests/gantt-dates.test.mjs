/** Mermaid schedules in local time. Compare its UTC answers with Relay in three separate processes. */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gantt } from '@mermaid-js/diagram-gantt'
import { parseGantt } from '@mermaid-js/diagram-gantt/language'
import { dateFormat } from '../dist/source/gantt/date-format.js'
import { daysOff } from '../dist/source/gantt/days-off.js'
import { unknownTask, wrongDate } from '../dist/source/gantt/problems.js'
import { schedule } from '../dist/source/gantt/schedule.js'

const iso = 'YYYY-MM-DD'
const day = 86_400_000
const time = text => Date.parse(text.includes('T') ? text + 'Z' : text)
const times = (from, to, next = to) => ({ from: time(from), to: time(to), next: time(next) })

function parse(source) {
  const { model, diagnostics } = parseGantt(source)
  assert.deepEqual(diagnostics.filter(d => d.severity === 'error'), [], source)
  return model
}

function span(source, start, end) {
  const line = source.slice(0, start).split('\n').length
  const column = start - source.lastIndexOf('\n', start - 1)
  return { start, end, line, column, endColumn: column + end - start }
}

function places({ source, tasks, dateFormat }) {
  const data = i => tasks[i].dataRange
  const token = (text, at) => {
    const start = source.indexOf(text, at)
    assert.ok(start >= 0, text)
    return span(source, start, start + text.length)
  }
  const field = (i, which) => {
    const { start, end } = data(i)
    const commas = [...source.slice(start, end).matchAll(/,/g)]
    const before = commas.at(which === 'end' ? -1 : -2)?.index ?? 0
    return token(tasks[i][which], start + before + 1)
  }
  return {
    data: i => span(source, data(i).start, data(i).end),
    id: i => token(tasks[i].id, data(i).start),
    field,
    word: (i, which, id) => token(id, field(i, which).start + 6),
    format: token(dateFormat.trim(), source.indexOf('dateFormat')),
  }
}

function relay(source) {
  const model = parse(source)
  const format = dateFormat(model.dateFormat.trim() || iso)
  assert.ok(!('unknown' in format), model.dateFormat)
  return schedule(model, places(model), format)
}

const chart = body => relay('gantt\n' + body)

const context = {
  now: Date.UTC(2000, 0, 1),
  config: {},
  warn() {},
  theme: { number: () => 16, value: () => 'sans-serif' },
  measurer: { width: text => 7 * text.length, metrics: () => ({ ascent: 10, descent: 3, lineHeight: 14 }) },
}

// Bars come in drawing order. Compare in source order, after applying Relay's rules for whole days
// and the single point it shows for a milestone. Keep the unrounded end for the following task.
function expected(model) {
  const { bars } = gantt.layout(model, context)
  assert.equal(bars.length, model.tasks.length)
  const timed = /H|x|X/.test(model.dateFormat)
  const round = value => timed ? value : Math.round(value / day) * day
  return bars.sort((a, b) => a.task - b.task).map(({ start, end, renderEnd, milestone }) => {
    if (milestone) {
      const middle = (start + end) / 2
      const at = timed ? middle : Math.floor(middle / day) * day
      return { from: at, to: at, next: end }
    }
    const from = round(start)
    const to = round(renderEnd ?? end)
    return { from, to: !timed && to === from ? from + day : to, next: end }
  })
}

const guesses = new Set([
  'gantt-cases/tag-after-a-field', 'gantt-cases/comments-and-directives',
  'gantt-cases/no-date-format', 'v12-docs/gantt.md#11',
])

const refused = {
  GANTT_NO_START: [
    'first-task-without-start', 'percent-at-a-token-start', 'percent-comment-lines', 'comment-forms',
    'percent-task-text', 'reject-top-axis-and-inclusive-end-dates-prefixes', 'weekday-and-weekend-forms',
    'weekday-and-weekend-word-bounds', 'hash-and-semicolon-in-section-and-title', 'blank-runs',
    'acc-hash-and-semicolon', 'acc-across-lines', 'acc-descr-block-forms', 'acc-keywords-as-task-text',
    'open-directive-forms', 'cr-line-breaks', 'crlf-accessibility', 'crlf-percent-comments',
    'cr-then-comment-after-task', 'task-on-the-header-line', 'mid-line-directive-across-lines',
    'mid-line-directive-in-task', 'mid-line-directive-in-title-and-section', 'mid-line-directive-in-comment',
  ],
  GANTT_INVALID_DATE: [
    'invalid-date', 'click-blank-runs-and-tabs', 'click-call-across-lines',
    'click-line-breaks-in-arguments-and-link',
    'text-after-click', 'click-hash-semicolon-percent-inside', 'semicolon-and-percent-in-click-ids',
    'click-entities-in-link', 'quotes-in-tags', 'mid-line-directive-in-link',
  ],
  GANTT_TOO_MANY_FIELDS: ['too-many-fields'],
  GANTT_EXCLUDED_ALL: ['reject-excluding-every-day'],
}

function corpus() {
  const read = file => readFileSync(new URL('mermaid/gantt-' + file, import.meta.url), 'utf8')
  const cases = [...JSON.parse(read('cases.json')), ...JSON.parse(read('v12-specs.json'))]
  const docs = [...read('docs.md').matchAll(/```mermaid\n([\s\S]*?)```/g)]
  assert.equal(docs.length, 11)
  const results = []
  const errors = {}
  let drawable = 0
  for (const { id, source } of cases) {
    const { model, diagnostics } = parseGantt(source)
    if (diagnostics.some(d => d.severity === 'error') || !model.tasks.length) continue
    let dates
    try {
      dates = expected(model)
    } catch (error) {
      const code = error.diagnostics?.[0]?.code
      if (!code) throw error
      errors[code] ??= []
      errors[code].push(id.slice('gantt-cases/'.length))
      // The reader rejects the fourth field before it calls schedule. Places has no fourth field.
      if (code !== 'GANTT_TOO_MANY_FIELDS')
        results.push({ id, source, error: code === 'GANTT_EXCLUDED_ALL' ? 'E_CONFLICT' : 'E_SYNTAX' })
      continue
    }
    if (guesses.has(id)) {
      results.push({ id, source, error: 'E_SYNTAX' })
      continue
    }
    drawable++
    if (id === 'gantt-cases/one-field-tasks') {
      // Mermaid draws the last task backwards. Compare its valid prefix, then require the conflict.
      assert.ok(dates[3].next < dates[3].from)
      results.push({ id, source, error: 'E_CONFLICT' })
      results.push({ id, source: source.slice(0, model.tasks[3].range.start), dates: dates.slice(0, 3) })
    } else results.push({ id, source, dates })
  }
  assert.deepEqual(errors, refused)
  assert.equal(drawable, 53)
  for (const [i, [, source]] of docs.entries())
    results.push({ id: 'documentation ' + (i + 1), source, dates: expected(parse(source)) })
  return results
}

function randomChart(seed) {
  let state = seed
  const pick = list => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return list[Math.floor(state / 2 ** 32 * list.length)]
  }
  const start = pick(['2027-01-31', '2028-02-29', '2027-03-13', '2027-11-06', '2026-12-25'])
  const clock = pick(['', ' 08:15', '', ' 23:30'])
  const length = () => pick(['1M', '1y', '1.5d', '2d', '5d', '1.5w', '12h', '48h', '30m', '10s', '100ms'])
  const lines = [
    'gantt', 'dateFormat ' + iso + (clock ? ' HH:mm' : ''),
    pick(['', 'excludes weekends', 'excludes sunday, wednesday', 'excludes weekends, 2027-01-01']),
    pick(['', 'weekend friday', 'includes 2027-03-14, 2027-11-07']),
    'Design :a, ' + start + clock + ', ' + length(),
    'Review :b, ' + pick(['after a', start + clock]) + ', ' + length(),
    'Launch :c, after a b, ' + length(),
    'Observe :' + length(),
    'Prepare :prep, ' + start + clock + ', until c',
  ]
  return lines.join('\n')
}

function oracle() {
  const cases = corpus()
  for (const body of [
    'dateFormat MM-DD\nexcludes weekends\nFriday :01-07, 1d\nLeap day :02-29, 1d',
    'dateFormat x\nLog :1800000000123, 1800000000999',
    'Spring :2027-03-13, 48h\nFall :2027-11-06, 48h',
    'dateFormat DD-MM-YYYY\nexcludes weekends\nWork :08-01-2027, 09-01-2027',
  ]) {
    const source = 'gantt\n' + body
    cases.push({ id: body, source, dates: expected(parse(source)) })
  }
  // Mermaid reads an X start as milliseconds but an X end as seconds. Relay uses seconds for both.
  const source = 'gantt\ndateFormat X\nLog :1800000000, 1800000090'
  const dates = expected(parse(source))
  assert.deepEqual(dates, [{ from: 1800000000, to: 1800000090000, next: 1800000090000 }])
  cases.push({ id: 'X', source, dates: [times('2027-01-15T08:00', '2027-01-15T08:01:30')] })
  for (let i = 0; i < 500; i++) {
    const seed = Math.imul(i + 1, 2654435761) >>> 0
    const source = randomChart(seed)
    try {
      cases.push({ id: 'seed ' + seed, source, dates: expected(parse(source)) })
    } catch (cause) {
      throw new Error('Mermaid, seed ' + seed + '\n' + source, { cause })
    }
  }
  return JSON.stringify(cases)
}

function compare() {
  for (const { id, source, dates, error } of JSON.parse(readFileSync(0, 'utf8'))) {
    try {
      if (error) assert.throws(() => relay(source), e => (e.diagnostic ?? e).code === error)
      else assert.deepEqual(relay(source), dates)
    } catch (cause) {
      throw new Error(id + ' in ' + process.env.TZ + '\n' + source, { cause })
    }
  }
}

if (process.argv[2] === '--compare') {
  compare()
} else {
  formats()
  exclusions()
  scheduling()
  problems()
  let input
  for (const TZ of ['UTC', 'America/Chicago', 'Asia/Tokyo']) {
    test('Relay in ' + TZ + ' agrees with Mermaid in UTC on the corpus, docs and 500 seeded charts', () => {
      const original = process.env.TZ
      try {
        process.env.TZ = 'UTC'
        input ??= oracle()
      } finally {
        if (original === undefined) delete process.env.TZ
        else process.env.TZ = original
      }
      const run = spawnSync(process.execPath, [import.meta.filename, '--compare'], {
        env: { ...process.env, TZ }, input, encoding: 'utf8',
      })
      assert.ifError(run.error)
      assert.equal(run.status, 0, run.stderr)
    })
  }
}

function formats() {
  for (const [pattern, text, utc, timed, without] of [
    ['YYYY', '2027', '2027-01-01', false],
    ['YY/M/D', '68/2/9', '2068-02-09', false],
    ['DD MMM YY', '31 Dec 69', '1969-12-31', false],
    ['MMMM Do, YYYY', 'February 21st, 2027', '2027-02-21', false],
    ['MM-DD', '02-29', '2000-02-29', false, 'year'],
    ['YYYY.MM.DD [at] H:m:s', '2027.03.20 at 9:4:3', '2027-03-20T09:04:03', true],
    ['HH:mm:ss.SSS', '23:05:07.012', '2000-01-01T23:05:07.012', true, 'date'],
    ['hh:mm A', '12:04 AM', '2000-01-01T00:04', true, 'date'],
    ['h:mm a', '1:05 pm', '2000-01-01T13:05', true, 'date'],
    ['x', '1800000000123', '2027-01-15T08:00:00.123', true],
    ['X', '1800000000', '2027-01-15T08:00', true],
  ]) {
    test(pattern + ' reads and writes ' + text + ' with fixed defaults for missing parts', () => {
      const format = dateFormat(pattern)
      assert.equal(format.times, timed)
      assert.equal(format.without, without)
      assert.equal(format.read(text), time(utc))
      assert.equal(format.write(time(utc)), text)
    })
  }

  test('offsets move a moment across midnight in either direction', () => {
    const east = dateFormat('YYYY-MM-DD[T]HH:mmZ')
    const west = dateFormat('YYYY-MM-DD HH:mm ZZ')
    assert.equal(east.read('2027-01-01T01:00+05:30'), time('2026-12-31T19:30'))
    assert.equal(west.read('2027-12-31 23:15 -0600'), time('2028-01-01T05:15'))
    assert.equal(east.write(0), '1970-01-01T00:00+00:00')
    assert.equal(west.write(0), '1970-01-01 00:00 +0000')
  })

  test('an unknown letter is reported unless it is inside a literal', () => {
    assert.deepEqual(dateFormat('YYYY-Q'), { unknown: 'Q' })
    assert.equal(dateFormat('YYYY+[Q]').read('2027+Q'), time('2027-01-01'))
  })

  test('ordinal endings account for the teens', () => {
    const ordinal = dateFormat('Do')
    for (const text of ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '22nd', '23rd', '31st'])
      assert.equal(ordinal.read(text), Date.UTC(2000, 0, parseInt(text, 10)), text)
  })

  for (const [pattern, inputs] of [
    [iso, ['2027-02-30', '2027-02-29', '2027-00-01', '2027-01-00', '2027-1-04', '2027-01-04x', 'x2027-01-04']],
    ['Do', ['1th', '11st', '12nd', '13rd', '22th']],
    ['hh:mm A', ['00:15 AM', '13:00 PM', '01:60 AM']],
    ['HH:mm:ss', ['24:00:00', '00:00:60']],
    ['x', ['9'.repeat(400), '123ms']],
  ]) {
    test(pattern + ' refuses impossible values and partial matches', () => {
      const format = dateFormat(pattern)
      for (const text of inputs) assert.equal(format.read(text), undefined, text)
    })
  }
}

function exclusions() {
  const settings = (lines, format = iso) => daysOff(parse('gantt\n' + lines), dateFormat(format))

  test('a weekend starts on Saturday unless the chart chooses Friday', () => {
    const dates = ['2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11'].map(time)
    const usual = settings('excludes weekends')
    const early = settings('excludes weekends\nweekend friday')
    assert.deepEqual(dates.map(usual.isOff), [false, true, true, false])
    assert.deepEqual(dates.map(early.isOff), [true, true, false, false])
  })

  test('an included date overrides an excluded weekday for the whole day', () => {
    const { isOff, unread } = settings('excludes monday, 05-01-2027, 2027-01-06, weekdays\nincludes 2027-01-04',
      'DD-MM-YYYY')
    assert.deepEqual(unread, ['weekdays'])
    assert.equal(isOff(time('2027-01-04T14:30')), false)
    assert.equal(isOff(time('2027-01-11T14:30')), true)
    assert.equal(isOff(time('2027-01-05T23:59')), true)
    assert.equal(isOff(time('2027-01-06')), true)
    assert.equal(isOff(time('2027-01-07')), false)
  })
}

function scheduling() {
  for (const [length, end] of [
    ['1M', '2027-02-28'], ['2M', '2027-03-31'], ['1y', '2028-01-31'], ['1.5d', '2027-02-02'],
    ['1.5w', '2027-02-11'], ['1.5h', '2027-01-31T01:30'], ['30m', '2027-01-31T00:30'],
    ['10s', '2027-01-31T00:00:10'], ['100ms', '2027-01-31T00:00:00.100'],
  ]) {
    test('31 January plus ' + length + ' ends on ' + end, () => {
      assert.deepEqual(chart('dateFormat YYYY-MM-DD HH:mm\nA :2027-01-31 00:00, ' + length),
        [times('2027-01-31', end)])
    })
  }

  test('a year from leap day ends on the last day of February', () => {
    assert.deepEqual(chart('A :2028-02-29, 1y'), [times('2028-02-29', '2029-02-28')])
  })

  test('48 hours across either Chicago clock change is exactly two days', () => {
    assert.deepEqual(chart('Spring :2027-03-13, 48h\nFall :2027-11-06, 48h'), [
      times('2027-03-13', '2027-03-15'), times('2027-11-06', '2027-11-08'),
    ])
  })

  test('a month and day use the leap day and weekends of 2000', () => {
    assert.deepEqual(chart('dateFormat MM-DD\nexcludes weekends\nFriday :01-07, 1d\nLeap day :02-29, 1d'), [
      times('2000-01-07', '2000-01-08', '2000-01-10'), times('2000-02-29', '2000-03-01'),
    ])
  })

  for (const [pattern, fields, from, to] of [
    ['x', '1800000000123, 1800000000999', 1800000000123, 1800000000999],
    ['X', '1800000000, 1800000090', 1800000000000, 1800000090000],
  ]) {
    test(pattern + ' uses the same units for the start and end', () => {
      assert.deepEqual(chart('dateFormat ' + pattern + '\nLog :' + fields), [{ from, to, next: to }])
    })
  }

  test('a one-field task follows the previous end across sections, before rounding', () => {
    const tasks = chart('section Design\nA :2027-01-04, 12h\nsection Build\nB :12h\nC :1d')
    assert.deepEqual(tasks.map(t => t.next), [
      time('2027-01-04T12:00'), time('2027-01-05'), time('2027-01-06'),
    ])
    assert.deepEqual(tasks[2], times('2027-01-05', '2027-01-06'))
  })

  test('a day chart rounds both ends to the nearest day and gives an empty bar one day', () => {
    assert.deepEqual(chart('A :2027-01-04, 0d\nB :2027-01-04, 44h\nC :24h'), [
      times('2027-01-04', '2027-01-05', '2027-01-04'),
      times('2027-01-04', '2027-01-06', '2027-01-05T20:00'),
      times('2027-01-06', '2027-01-07', '2027-01-06T20:00'),
    ])
  })

  test('after waits for the latest end and until chooses the earliest start, including later tasks', () => {
    assert.deepEqual(chart('A :after b c, until d e\nB :b, 2027-01-01, 1d\nC :c, 2027-01-01, 4d\n' +
      'D :d, 2027-01-12, 1d\nE :e, 2027-01-09, 1d'), [
      times('2027-01-05', '2027-01-09'), times('2027-01-01', '2027-01-02'),
      times('2027-01-01', '2027-01-05'), times('2027-01-12', '2027-01-13'),
      times('2027-01-09', '2027-01-10'),
    ])
  })

  test('a Friday finish leaves the weekend out of the bar and passes Monday to the next task', () => {
    assert.deepEqual(chart('excludes weekends\nRetry :retries, 2027-01-04, 5d\n' +
      'Provider :provider, after retries, 10d\nCut over :milestone, cut, after provider, 0d'), [
      times('2027-01-04', '2027-01-09', '2027-01-11'),
      times('2027-01-11', '2027-01-23', '2027-01-25'),
      times('2027-01-25', '2027-01-25'),
    ])
  })

  test('an excluded start stays put and each newly reached day off delays the next start', () => {
    assert.deepEqual(chart('excludes weekends, 2027-01-11\nA :2027-01-09, 1d\nB :1d'), [
      times('2027-01-09', '2027-01-10', '2027-01-12'), times('2027-01-12', '2027-01-13'),
    ])
  })

  test('days off push until but leave a written ISO end alone', () => {
    assert.deepEqual(chart('excludes weekends\nA :2027-01-04, until b\nB :b, 2027-01-09, 2027-01-10'), [
      times('2027-01-04', '2027-01-09', '2027-01-11'), times('2027-01-09', '2027-01-10'),
    ])
  })

  test('inclusiveEndDates adds a day only to a written end', () => {
    assert.deepEqual(chart('inclusiveEndDates\nA :2027-01-04, 2027-01-05\nB :1d'), [
      times('2027-01-04', '2027-01-06'), times('2027-01-06', '2027-01-07'),
    ])
  })

  test('a milestone falls on the day containing its midpoint', () => {
    assert.deepEqual(chart('Launch :milestone, 2027-01-04, 3d'), [
      times('2027-01-05', '2027-01-05', '2027-01-07'),
    ])
  })

  test('a timed milestone keeps its exact midpoint and passes its end to the next task', () => {
    assert.deepEqual(chart('dateFormat HH:mm\nLaunch :milestone, 17:49, 2m\nA :5m'), [
      times('2000-01-01T17:50', '2000-01-01T17:50', '2000-01-01T17:51'),
      times('2000-01-01T17:51', '2000-01-01T17:56'),
    ])
  })
}

const allDays = 'excludes monday tuesday wednesday thursday friday saturday sunday\n'
const circle = [
  'E_CONFLICT', 'These tasks wait for each other, so none can start.', 'Give one of them a date.',
]
const excluded = [
  'E_CONFLICT', 'Every day is excluded, so this task never ends.', 'Leave a day out of excludes.',
]

/** Relay's messages have a curly apostrophe. */
const straight = text => text.replaceAll('’', "'")

function diagnostic(run, range, code, message, repair) {
  assert.throws(run, error => {
    const problem = error.diagnostic ?? error
    if (!problem.code) throw error
    assert.equal(problem.code, code)
    assert.deepEqual(problem.range, range)
    if (message) assert.deepEqual([problem.message, problem.repair].map(straight), [message, repair])
    return true
  })
}

function refuses(body, token, ...details) {
  const source = 'gantt\n' + body
  const start = source.indexOf(token)
  assert.ok(start >= 0)
  diagnostic(() => relay(source), span(source, start, start + token.length), ...details)
}

function problems() {
  test('the repair rewrites a misplaced ISO date in the requested format', () => {
    refuses('dateFormat DD-MM-YYYY\nWork :plan, 2027-03-20, 1d', '2027-03-20',
      'E_SYNTAX', "This date isn't written as DD-MM-YYYY.", 'Write it as 20-03-2027.')
  })

  test('the repair for an impossible date gives 31 January in the requested format', () => {
    const range = span('31/02/2027', 0, 10)
    const format = dateFormat('DD/MM/YYYY')
    diagnostic(() => wrongDate(range, '31/02/2027', { text: 'DD/MM/YYYY', write: format.write }),
      range, 'E_SYNTAX', "This date isn't written as DD/MM/YYYY.", 'Write it as 31/01/2027.')
  })

  for (const length of ['5 d', '-5d', '1d %% trailing']) {
    test('the whole invalid length ' + length + ' is marked', () => {
      refuses('Work :plan, 2027-03-20, ' + length, length,
        'E_SYNTAX', "This isn't a date or a length of time.", 'Write an end like 5d, 2w or 2027-01-31.')
    })
  }

  test('an unknown task marks only the missing ID in after', () => {
    refuses('Retry :retries, 2027-01-04, 5d\nProvider :provider, after nope, 1d\n' +
      'Cut :cut, 2027-01-25, 1d', 'nope', 'E_REFERENCE', 'No task has the ID nope.',
      'Use the ID of a task in this chart: retries, provider or cut.')
  })

  test('an unknown task in until marks only that ID', () => {
    refuses('Retry :retries, 2027-01-04, until cut nope\nCut :cut, 2027-01-25, 1d', 'nope', 'E_REFERENCE')
  })

  test('a repair names at most three IDs with the closest match first', () => {
    const range = span('after provder', 6, 13)
    diagnostic(() => unknownTask(range, 'provder', ['unrelated', 'providers', 'provider', 'providers2']),
      range, 'E_REFERENCE', 'No task has the ID provder.',
      'Use the ID of a task in this chart: provider, providers or providers2.')
  })

  test('a cycle marks the first start in the cycle in source order', () => {
    refuses('A :a, 2027-01-04, 1d\nB :b, after c, 1d\nC :c, after b, 1d', 'after c', ...circle)
  })

  test('a task cannot wait for itself', () => {
    refuses('A :a, after a, 1d', 'after a', ...circle)
  })

  test('a cycle through until also marks the first start', () => {
    refuses('A :a, 2027-01-04, until b\nB :b, after a, 1d', '2027-01-04', ...circle)
  })

  test('the first task needs a start, even with a tag', () => {
    refuses('Work :active, 5d', ':active, 5d', 'E_SYNTAX', 'The first task needs a start.',
      'Write a date before the end: 2027-01-04, 5d.')
  })

  test('an end before its start marks the end', () => {
    refuses('Work :plan, 2027-01-04, 2027-01-03', '2027-01-03', 'E_CONFLICT',
      'This task ends before it starts.', 'Change its start or its end.')
  })

  test('excluding every day reports why the task cannot finish', () => {
    refuses(allDays + 'Work :plan, 2027-01-04, 1d', '1d', ...excluded)
  })

  test('a task can pass exactly 10,000 excluded days', () => {
    assert.equal(chart(allDays + 'includes 2054-05-23\nWork :2027-01-04, 1d')[0].next, time('2054-05-23'))
  })

  test('10,001 excluded days are too many even when a later day is included', () => {
    refuses(allDays + 'includes 2054-05-24\nWork :2027-01-04, 1d', '1d', ...excluded)
  })

  test('the chart can span exactly one hundred years', () => {
    assert.deepEqual(chart('Work :2027-01-04, 2127-01-04'), [times('2027-01-04', '2127-01-04')])
  })

  test('one day over a century marks the latest end even if written first', () => {
    refuses('Finish :2127-01-04, 2127-01-05\nStart :2027-01-04, 1d', '2127-01-05',
      'E_LIMIT', 'A plan can cover up to 100 years.', 'Check the year in this date.')
  })

  for (const start of ['2027-02-30', '0000-01-01', 'after']) {
    test('a start of ' + start + ' cannot be guessed', () => {
      refuses('Work :plan, ' + start + ', 1d', start, 'E_SYNTAX')
    })
  }

  test('an empty start field cannot supply a date', () => {
    const source = 'gantt\nWork :plan,, 1d'
    const start = source.indexOf(',,') + 1
    diagnostic(() => relay(source), span(source, start, start), 'E_SYNTAX')
  })

  test('a 400-digit duration is refused at the length', () => {
    const length = '9'.repeat(400) + 'd'
    const source = 'gantt\nWork :2027-01-04, ' + length
    assert.throws(() => relay(source), error => {
      const { code, range } = error.diagnostic ?? error
      if (!code) throw error
      assert.deepEqual(range, span(source, source.indexOf(length), source.length))
      return code === 'E_SYNTAX' || code === 'E_LIMIT'
    })
  })
}
