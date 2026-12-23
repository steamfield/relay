/** The dates and words of a Gantt chart that no diagram in the other tests shows. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { insideText } from '../dist/contract.js'
import { readDay, spanOf, startOfMonth, startOfWeek, writeDay } from '../dist/plan-dates.js'
import { changesWords, dateWords, joined, sectionWords } from '../dist/plan-words.js'

const task = (from, to = from, more = {}) => ({ id: 'a', from, to, ...more })
const planOf = (tasks, more = {}) => ({ tasks, ...more })
const plan = planOf([task('2027-01-04', '2027-01-09')])

test('a day is read back as it was written, and nothing else is a day', () => {
  for (const day of ['2027-01-11', '2028-02-29', '0099-03-01']) assert.equal(writeDay(readDay(day)), day)
  assert.equal(writeDay(readDay('2027-01-11T09:30:00.000'), true), '2027-01-11T09:30:00.000')
  for (const wrong of ['2027-02-30', '2027-13-01', '2027-1-4', '2027-01-11T09:30', '2027-01-11T24:00:00.000', '+010000-01-01', ''])
    assert.equal(readDay(wrong), undefined, wrong)
})

test('a week starts on the day the author chose, and a month on its first', () => {
  const thursday = readDay('2027-01-14T15:00:00.000')
  assert.equal(writeDay(startOfWeek(thursday)), '2027-01-11')
  assert.equal(writeDay(startOfWeek(thursday, 0)), '2027-01-10')
  assert.equal(writeDay(startOfWeek(thursday, 5)), '2027-01-08')
  assert.equal(writeDay(startOfWeek(readDay('2027-01-11'))), '2027-01-11')
  assert.equal(writeDay(startOfMonth(thursday)), '2027-01-01')
  assert.equal(writeDay(startOfMonth(readDay('2027-01-31'), 1)), '2027-02-01')
  assert.equal(writeDay(startOfMonth(readDay('2027-12-31'), 2)), '2028-02-01')
})

test('a span includes the day of a key date that comes last', () => {
  const tasks = [task('2027-02-01', '2027-02-20'), task('2027-01-04', '2027-01-23'), task('2027-02-22')]
  assert.deepEqual(spanOf(tasks, {}), { from: '2027-01-04', to: '2027-02-23' })
})

test('dates say a month once, and leave out the day after the last', () => {
  const said = (from, to, style) => dateWords({ from, to }, plan, style)
  assert.equal(said('2027-01-11', '2027-01-23'), '11 to 22 January')
  assert.equal(said('2027-01-28', '2027-02-04'), '28 January to 3 February')
  assert.equal(said('2027-01-25', '2027-01-26'), '25 January')
  assert.equal(said('2027-01-25', '2027-01-25'), '25 January')
  assert.equal(said('2027-06-14', '2027-09-11', { short: true }), '14 June to 10 Sept')
})

test('a year is said when it is not the one the plan starts in, and when it is asked for', () => {
  const said = (from, to, more, style) => dateWords({ from, to }, { ...plan, ...more }, style)
  assert.equal(said('2027-12-20', '2028-01-06'), '20 December 2027 to 5 January 2028')
  assert.equal(said('2028-01-03', '2028-01-09'), '3 to 8 January 2028')
  assert.equal(said('2027-12-20', '2028-01-01'), '20 to 31 December')
  assert.equal(said('2027-01-04', '2027-01-26', {}, { year: true }), '4 to 25 January 2027')
  assert.equal(said('2027-12-20', '2028-01-06', { without: 'year' }, { year: true }), '20 December to 5 January')
})

test('a plan with times says the clock, and its date once', () => {
  const said = (from, to, more) => dateWords({ from: from + ':00.000', to: to + ':00.000' }, { ...plan, times: true, ...more })
  assert.equal(said('2027-01-11T09:00', '2027-01-11T17:00'), '11 January, 09:00 to 17:00')
  assert.equal(said('2027-01-11T09:00', '2027-01-12T17:30'), '11 January, 09:00 to 12 January, 17:30')
  assert.equal(said('2027-01-11T09:00', '2027-01-11T09:00'), '11 January, 09:00')
  assert.equal(said('2000-01-01T23:00', '2000-01-02T01:00', { without: 'date' }), '23:00 to 01:00')
  const brief = { from: '2027-01-11T09:00:05.000', to: '2027-01-11T09:00:06.250' }
  assert.equal(dateWords(brief, { ...plan, times: true }), '11 January, 09:00:05 to 09:00:06.250')
})

test('what a task changes names the parts, where they are, or the whole diagram', () => {
  const parts = (...names) => names.map((name) => ({ id: name, name }))
  assert.equal(changesWords({ parts: parts('Payments') }), 'Changes Payments')
  assert.equal(changesWords({ parts: parts('Paid', 'Refunded'), place: 'Orders' }), 'Changes Paid and Refunded in Orders')
  assert.equal(changesWords({ parts: [], place: 'Online shop' }), 'Changes Online shop')
  assert.equal(joined(['Payments', 'Orders', 'Email']), 'Payments, Orders and Email')
})

test('a closed section counts its tasks and says when all of them are done', () => {
  const done = { status: 'done' }
  const tasks = [task('2027-01-04', '2027-01-23', done), task('2027-02-22', '2027-02-22', { ...done, milestone: true })]
  assert.equal(sectionWords(tasks, planOf(tasks)), '2 tasks, all done, 4 January to 22 February')
  assert.equal(sectionWords([tasks[0], task('2027-01-25', '2027-01-27')], plan), '2 tasks, 4 to 26 January')
  assert.equal(sectionWords([tasks[1]], plan), '1 task, done, 22 February')
})

test('a part that opens a plan says how many tasks are in it', () => {
  assert.equal(insideText({ type: 'gantt', count: 1 }), '1 task')
  assert.equal(insideText({ type: 'gantt', count: 9 }), '9 tasks')
})
