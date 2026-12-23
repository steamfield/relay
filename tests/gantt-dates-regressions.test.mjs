/** Dates in a Gantt chart that Mermaid's own cases and the shared tests of the scheduler leave out. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gantt } from '@mermaid-js/diagram-gantt'
import { parseGantt } from '@mermaid-js/diagram-gantt/language'
import { dateFormat } from '../dist/source/gantt/date-format.js'
import { daysOff } from '../dist/source/gantt/days-off.js'
import { schedule } from '../dist/source/gantt/schedule.js'

const iso = 'YYYY-MM-DD'
const clock = 'dateFormat YYYY-MM-DD HH:mm\n'
const utc = (text) => Date.parse(text.includes('T') ? text + 'Z' : text)
const straight = (text) => text.replaceAll('’', "'")

/** Names a place instead of measuring it. The reader finds the real ranges, and its own tests check them. */
const places = {
  id: (task) => `id ${task}`,
  field: (task, field) => `${field} ${task}`,
  word: (task, field, id) => `${id} in ${field} ${task}`,
  data: (task) => `data ${task}`,
  format: 'format',
}

function chart(body) {
  const { model } = parseGantt('gantt\n' + body)
  return schedule(model, places, dateFormat(model.dateFormat.trim() || iso))
}

function problem(body) {
  try {
    chart(body)
  } catch (error) {
    if (!error.diagnostic) throw error
    const { code, range, message, repair } = error.diagnostic
    return { code, range, message: straight(message), repair: straight(repair) }
  }
  assert.fail('Expected a problem in ' + body)
}

/** Every bar as Mermaid schedules it, in the order of the source. Run in any time zone without a clock change. */
function mermaid(body) {
  const { bars } = gantt.layout(parseGantt('gantt\n' + body).model, {
    now: 0,
    config: {},
    warn() {},
    theme: { number: () => 16, value: () => 'sans-serif' },
    measurer: { width: (text) => 7 * text.length, metrics: () => ({ ascent: 10, descent: 3, lineHeight: 14 }) },
  })
  return bars.sort((a, b) => a.task - b.task).map(({ start, end, renderEnd = end }) => [end - start, renderEnd - start])
}

for (const [length, end] of [
  ['1.5M', '2027-02-28'], ['0.5M', '2027-01-31'], ['1.5y', '2028-01-31'], ['0.4y', '2027-01-31'],
  ['1.15h', '2027-01-31T01:09'], ['1.5ms', '2027-01-31T00:00:00.001'],
])
  test('a length of ' + length + ' drops what Mermaid drops', () => {
    const body = clock + 'A :2027-01-31 00:00, ' + length
    const [{ from, next }] = chart(body)
    assert.equal(next, utc(end))
    assert.equal(next - from, mermaid(body)[0][0])
  })

test('a task that goes on after days off keeps them, and drops only those it ends with', () => {
  for (const [body, to, next] of [
    ['A :2027-01-08 00:00, 2d', '2027-01-12', '2027-01-12'],
    ['A :2027-01-09 06:00, 30h', '2027-01-10T12:00', '2027-01-11T12:00'],
    ['A :2027-01-08 12:00, 30h', '2027-01-09T18:00', '2027-01-11T18:00'],
  ]) {
    const source = clock + 'excludes weekends\n' + body
    const [task] = chart(source)
    assert.deepEqual([task.to, task.next], [utc(to), utc(next)], body)
    assert.deepEqual([[task.next - task.from, task.to - task.from]], mermaid(source), body)
  }
})

test('days off push a written end that has a time, one more day when ends are inclusive', () => {
  const [task] = chart(clock + 'inclusiveEndDates\nexcludes weekends\nA :2027-01-07 00:00, 2027-01-08 00:00')
  assert.deepEqual(task, { from: utc('2027-01-07'), to: utc('2027-01-09'), next: utc('2027-01-11') })
})

test('a date without a year is off in every year the chart reaches', () => {
  const { isOff } = daysOff({ excludes: ['01-05'], includes: [], weekend: 'saturday' }, dateFormat('MM-DD'))
  assert.deepEqual(['2000-01-05', '2001-01-05', '2001-01-06'].map((day) => isOff(utc(day))), [true, true, false])
})

test('an excluded moment that can never match a whole day is reported', () => {
  const settings = { excludes: ['202701051200', '202701060000'], includes: [], weekend: 'saturday' }
  const { isOff, unread } = daysOff(settings, dateFormat('YYYYMMDDHHmm'))
  assert.deepEqual(unread, ['202701051200'])
  assert.equal(isOff(utc('2027-01-06')), true)
})

test('characters of another script stand for themselves in a format', () => {
  assert.equal(dateFormat('YYYY年MM月DD日').read('2027年01月04日'), utc('2027-01-04'))
})

test('a long format of short numbers is refused without trying every split', { timeout: 2000 }, () => {
  assert.equal(dateFormat('Ms'.repeat(40)).read('1'.repeat(121)), undefined)
})

test('a start that is a length is told about the date it needs', () => {
  assert.deepEqual(problem('dateFormat DD-MM-YYYY\nA :5d, 3d'), {
    code: 'E_SYNTAX', range: 'start 0', message: "This date isn't written as DD-MM-YYYY.",
    repair: 'Write it as 31-01-2027.',
  })
})

test('the example start for a first task is in the format of the chart', () => {
  assert.equal(problem('dateFormat DD-MM-YYYY\nA :5d').repair, 'Write a date before the end: 04-01-2027, 5d.')
})

test('a chart whose tasks have no IDs is told how to give one', () => {
  const { code, range, repair } = problem('A :2027-01-04, 1d\nB :after nope, 1d')
  assert.deepEqual([code, range], ['E_REFERENCE', 'nope in start 1'])
  assert.equal(repair, 'Give the task you mean an ID, such as Write the plan :write, 2027-01-04, 5d.')
})

test('an ID an author wrote wins over the same one made up by Mermaid', () => {
  const tasks = chart('Made up :2027-02-01, 1d\nOwn :task1, 2027-01-04, 1d\nLast :last, after task1, 1d')
  assert.equal(tasks[2].from, utc('2027-01-05'))
})

test('a circle that opens with a task without a start marks its data', () => {
  const { code, range } = problem('Zero :zero, 2027-01-04, 1d\nA :until b\nB :b, after task1, 1d')
  assert.deepEqual([code, range], ['E_CONFLICT', 'data 1'])
})

test('a task outside a circle that waits for it is not blamed', () => {
  assert.equal(problem('Out :out, after b, 1d\nB :b, after c, 1d\nC :c, after b, 1d').range, 'start 1')
})

test('a year that needs five digits is refused', () => {
  assert.equal(problem('A :9999-12-01, 2M').code, 'E_LIMIT')
})
