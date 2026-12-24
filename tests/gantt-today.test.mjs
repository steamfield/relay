/** Today's line in a plan: which day it's on, where that day is, and what it must not touch. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { document as read } from './fixtures.mjs'
import { plan } from './gantt-fixtures.mjs'
import { article, mount, open, returnOn } from './gantt-page.mjs'

const chart = (body) => article('```mermaid\ngantt\n  %%@relay 1\n' + body + '\n```')
/** Ten tasks. The chart runs for 42 days, from 4 January to the end of 14 February 2027. */
const tenTasks = plan.source.replace(/^gantt\n/, '')
const ten = await chart(tenTasks)
/** 26 tasks and a marker. The chart runs for 273 days, from 1 January to the end of 30 September 2027. */
const long = await article(read('Examples/plan-long'))

/*
 * The strips go from x = 384 to 1063 in a wide drawing and from 12 to 308 on a phone. A day stands at
 * left + (right - left) * (days before it + 0.5) / days in the chart.
 */
const widths = { wide: { column: 1088, width: 1088 }, phone: { column: 328, width: 328 } }

/** What a reader sees of today: each line and each name, in the units of the drawing. */
const shown = (page) => page.evaluate(() => {
  // In a closed section only the first is false, and on paper only the second.
  const isSeen = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length > 0
  const seen = (selector) => [...document.querySelectorAll(selector)].filter(isSeen)
  const two = (number) => Math.round(number * 100) / 100
  return {
    lines: seen('[data-today="line"] path').map((line) => {
      const { x, y, width, height } = line.getBBox()
      const { top, bottom } = line.parentElement.dataset
      return { x: two(x + width / 2), whole: Math.abs(y - top) < 0.1 && Math.abs(y + height - bottom) < 0.1 }
    }),
    names: seen('[data-today="name"] text').map((name) => {
      const { x, width } = name.getBBox()
      return { says: name.textContent, left: x, middle: x + width / 2, right: x + width }
    }),
  }
})

/** Checks that every line is on this place and that one name goes with them. */
function at({ lines, names }, x, { count, width }) {
  assert.equal(lines.length, count)
  for (const line of lines) {
    assert.ok(Math.abs(line.x - x) < 0.05, `the line is at ${line.x} and not at ${x}`)
    assert.ok(line.whole, 'the line runs over its strip')
  }
  assert.deepEqual(names.map(({ says }) => says), ['Today'])
  const [{ left, right }] = names
  assert.ok(left >= 0 && right <= width, `the name goes from ${left} to ${right}`)
  assert.ok(left <= x + 1 && right >= x - 1, 'the name is at its line')
}
const nothing = { lines: [], names: [] }

for (const [name, { column, width }, count, x] of [
  ['a wide drawing', widths.wide, 1, 634.58],
  ['every strip of a phone', widths.phone, 10, 121.24],
])
  test(`on 19 January the line is in the middle of that day on ${name}, under its name`, async (t) => {
    const page = await open(t, ten, { column, now: '2027-01-19T12:00:00Z' })
    const today = await shown(page)
    at(today, x, { count, width })
    assert.ok(Math.abs(today.names[0].middle - x) < 1)
  })

for (const [name, { column, width }, count, first, last] of [
  ['a wide drawing', widths.wide, 1, 392.08, 1054.92],
  ['a phone', widths.phone, 10, 15.52, 304.48],
])
  test(`a page that stays open has a line from the first day to the last, and none around them, on ${name}`, async (t) => {
    const page = await open(t, ten, { column, now: '2027-01-03T23:59:00Z' })
    assert.deepEqual(await shown(page), nothing)
    await returnOn(page, '2027-01-04T00:00:00Z')
    at(await shown(page), first, { count, width })
    await returnOn(page, '2027-02-14T23:59:00Z')
    at(await shown(page), last, { count, width })
    await returnOn(page, '2027-02-15T00:00:00Z')
    assert.deepEqual(await shown(page), nothing)
  })

test('a page opened on the day after the last has no line', async (t) => {
  assert.deepEqual(await shown(await open(t, ten, { now: '2027-02-15T12:00:00Z' })), nothing)
})

test('at midnight in Tokyo an open page moves on to Tokyo’s day', async (t) => {
  const one = { count: 1, width: 1088 }
  // 23:59 on 18 January there, and then 00:01 on the 19th. In UTC it's the 18th both times.
  const page = await open(t, ten, { now: '2027-01-18T14:59:00Z', timeZone: 'Asia/Tokyo' })
  at(await shown(page), 618.42, one)
  await returnOn(page, '2027-01-18T15:01:00Z')
  at(await shown(page), 634.58, one)
})

test('the line stands in the middle of a day that loses an hour', async (t) => {
  // From 8 to 21 March, so 14 days. In New York the clocks change on the 14th, and it's 23:30 on that day.
  const html = await chart('dateFormat YYYY-MM-DD\nPlant the beans :plant, 2027-03-08, 5d\nWater them :water, 2027-03-15, 5d')
  const page = await open(t, html, { now: '2027-03-15T03:30:00Z', timeZone: 'America/New_York' })
  at(await shown(page), 699.25, { count: 1, width: 1088 })
})

/** From 08:00 to 18:00 on the day New York's clocks change. */
const hours = await chart('dateFormat YYYY-MM-DD HH:mm\nPack the van :pack, 2027-03-14 08:00, 4h\nDrive :drive, after pack, 6h')

for (const [name, { column, width }, count, x] of [
  ['a wide drawing', widths.wide, 1, 757.45],
  ['a phone', widths.phone, 2, 174.8],
])
  test(`a plan with times has the line at the reader’s hour and minute on ${name}`, async (t) => {
    // 13:30 in New York, five and a half hours after the start.
    const page = await open(t, hours, { column, now: '2027-03-14T17:30:00Z', timeZone: 'America/New_York' })
    at(await shown(page), x, { count, width })
  })

for (const [when, now] of [['before it starts', '2027-03-14T07:59:00Z'], ['when it has ended', '2027-03-14T18:00:00Z']])
  test(`a plan with times has no line on its own day ${when}`, async (t) => {
    assert.deepEqual(await shown(await open(t, hours, { now })), nothing)
  })

test('a plan from the year 100 has the line in that year and none today', async (t) => {
  // From 4 to 17 January.
  const html = await chart('dateFormat YYYY-MM-DD\nBuild the wall :build, 0100-01-04, 5d\nPaint it :paint, 0100-01-11, 5d')
  const page = await open(t, html, { now: '0100-01-05T12:00:00Z' })
  at(await shown(page), 456.75, { count: 1, width: 1088 })
  await returnOn(page, '2027-01-05T12:00:00Z')
  assert.deepEqual(await shown(page), nothing)
})

for (const [name, { column, width }, count, x] of [
  ['a wide drawing', widths.wide, 1, 835.42],
  // Two sections are open, with six tasks each. The other three have one strip.
  ['a phone, also in closed sections', widths.phone, 15, 208.79],
])
  test(`today’s name touches no marker and no date when they share a day, on ${name}`, async (t) => {
    const page = await open(t, long, { column, now: '2027-07-01T12:00:00Z' })
    at(await shown(page), x, { count, width })
    const touched = await page.evaluate(() => {
      const box = (element) => element.getBoundingClientRect()
      const words = [...document.querySelectorAll('[data-type="gantt"] svg text')].filter((e) => e.checkVisibility())
      const today = words.find((text) => text.textContent === 'Today')
      const a = box(today)
      return {
        marker: words.some((text) => text.textContent === 'Summer sale'),
        touched: words.filter((text) => text !== today).filter((text) => {
          const b = box(text)
          return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        }).map((text) => text.textContent),
      }
    })
    assert.deepEqual(touched, { marker: true, touched: [] })
  })

for (const [name, { column }] of Object.entries(widths))
  test(`nothing on the page moves when the line appears (${name})`, async (t) => {
    const page = await open(t, ten, { column, mount: false })
    const boxes = () => page.evaluate(() => [...document.querySelectorAll('main, main *')]
      .filter((element) => !element.closest('[data-today]'))
      .map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return [element.localName, x, y, width, height].join(' ')
      }))
    const before = await boxes()
    await mount(page)
    assert.equal((await shown(page)).names.length, 1)
    assert.deepEqual(await boxes(), before)
  })

test('paper has no line', async (t) => {
  const page = await open(t, ten)
  assert.equal((await shown(page)).lines.length, 1)
  await page.emulateMedia({ media: 'print' })
  assert.deepEqual(await shown(page), nothing)
})

test('a page without scripts says nothing about today', async (t) => {
  const page = await open(t, ten, { scripts: false })
  assert.equal(await page.getByText('Open to everyone').first().isVisible(), true)
  assert.equal(await page.getByText('Today', { exact: true }).count(), 0)
  assert.equal(await page.locator('[data-today] *').count(), 0)
})

for (const [name, body] of [
  ['`todayMarker off`', 'todayMarker off\n' + tenTasks],
  ['dates without a year', 'dateFormat MM-DD\nRetry failed charges :retries, 01-04, 30d'],
])
  test(`a plan with ${name} has no line`, async (t) => {
    const page = await open(t, await chart(body), { now: '2027-01-19T12:00:00Z' })
    assert.equal(await page.getByText('Retry failed charges').first().isVisible(), true)
    assert.deepEqual(await shown(page), nothing)
  })
