/** Trace ten full runs of both Shop roots using the real clock and rendered SVG. */
import assert from 'node:assert/strict'
import { loadavg } from 'node:os'
import { stage } from '../test/stage.mjs'
import { distribution, round, write } from './report.mjs'

async function watchPlayers() {
  const figures = [...document.querySelectorAll('relay-figure')].map((el) => el.shadowRoot)
  const plays = figures.map((el) => el.querySelector('#play'))
  const sliders = figures.map((el) => el.querySelector('#time'))
  const gaps = [],
    packets = figures.map(() => new Set())
  const start = performance.now()
  plays.forEach((button) => button.click())
  let previous
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Two-player run exceeded 20 seconds')), 20000)
    function track(now) {
      performance.mark('relay-frame')
      if (previous !== undefined) gaps.push(now - previous)
      previous = now
      figures.forEach((el, i) =>
        el.querySelectorAll('[data-packet]').forEach((p) => packets[i].add(p.dataset.packet)),
      )
      if (plays.some((el) => el.textContent.trim() !== 'Replay')) return requestAnimationFrame(track)
      clearTimeout(timeout)
      resolve()
    }
    requestAnimationFrame(track)
  })
  const final = figures.map((el, i) => ({
    time: sliders[i].valueAsNumber,
    play: plays[i].innerText,
    order: el.querySelector('[data-node="orders"]').dataset.state,
    payments: el.querySelector('[data-node="payments"]').dataset.state,
    packets: [...packets[i]],
  }))
  return { final, gaps, elapsed: performance.now() - start }
}

// Aggregate complete trace intervals without double-counting nested paints.
function perFrame(trace) {
  const marks = trace.filter((e) => e.name === 'relay-frame').sort((a, b) => a.ts - b.ts)
  const thread = marks[0]?.tid
  assert.ok(marks.length > 2)
  const result = {}
  for (const name of ['FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'Paint']) {
    const work = trace.filter((e) => e.name === name && e.tid === thread && e.dur).sort((a, b) => a.ts - b.ts)
    const frames = marks.map(() => 0)
    let index = 0,
      covered = 0
    for (const event of work) {
      while (index + 1 < marks.length && marks[index].ts < event.ts) index++
      const end = event.ts + event.dur
      frames[index] += Math.max(0, end - Math.max(covered, event.ts)) / 1000
      covered = Math.max(end, covered)
    }
    result[name] = { ...distribution(frames), total: round(frames.reduce((a, b) => a + b, 0)) }
  }
  return result
}

async function run(page, client) {
  const events = []
  const collect = ({ value }) => {
    for (const event of value)
      if (['relay-frame', 'FireAnimationFrame', 'UpdateLayoutTree', 'Layout', 'Paint'].includes(event.name))
        events.push(event)
  }
  const metrics = async () =>
    Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
  const flushed = Promise.withResolvers()
  client.once('Tracing.tracingComplete', flushed.resolve)
  client.on('Tracing.dataCollected', collect)
  await client.send('Tracing.start', {
    categories: 'devtools.timeline,blink.user_timing',
    transferMode: 'ReportEvents',
  })
  const before = await metrics()
  const { final, gaps, elapsed } = await page.evaluate(watchPlayers)
  const after = await metrics()
  await client.send('Tracing.end')
  await flushed.promise
  client.off('Tracing.dataCollected', collect)
  const expected = {
    time: 10000,
    play: 'Replay',
    order: 'done',
    payments: 'done',
    packets: ['orders>payments', 'payments>bank'],
  }
  assert.deepEqual(final, [expected, expected])
  const time = (key) => round((after[key] - before[key]) * 1000)
  const frame = perFrame(events)
  assert.ok(frame.Paint.total > 0 && frame.FireAnimationFrame.total > 0)
  return {
    elapsed: round(elapsed),
    loadavg: loadavg(),
    frameGap: distribution(gaps),
    over25ms: gaps.filter((v) => v > 25).length,
    scriptMs: time('ScriptDuration'),
    styleMs: time('RecalcStyleDuration'),
    layoutMs: time('LayoutDuration'),
    frame,
  }
}

const env = await stage()
try {
  const viewport = { width: 1120, height: 1800 }
  const page = await env.browser.newPage({ viewport })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  await page.goto(env.url + '/#duo')
  await page.locator('relay-figure').nth(1).locator('#drawing svg').waitFor({ timeout: 10000 })
  const visible = await page
    .locator('#drawing svg')
    .evaluateAll((elements) => elements.map((svg) => svg.getBoundingClientRect().bottom < innerHeight))
  assert.deepEqual(visible, [true, true])
  const runs = []
  for (let i = 0; i < 10; i++) {
    const result = await run(page, client)
    runs.push(result)
    console.log(i + 1, result.frameGap, result.frame.Paint)
  }
  assert.deepEqual(errors, [])
  write('playback', { chromium: env.browser.version(), viewport, runs })
} finally {
  await env.close()
}
