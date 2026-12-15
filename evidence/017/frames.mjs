/** Wall-clock runs in one visible page. Include synchronous style and geometry flushes. */
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { cpus } from 'node:os'
import { writeFileSync } from 'node:fs'
import { compile, renderFigure } from 'relay-diagrams'
import { cases, value } from '../../tests/fixtures.mjs'

const player = await build({
  entryPoints: ['relay-diagrams/player'],
  bundle: true,
  globalName: 'Relay',
  write: false,
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 1700 } })
  const scenes = await Promise.all(['rr', 'foreman'].map(async (name) => value(await compile(cases[name]))))
  await page.setContent(
    scenes.map((scene, i) => value(renderFigure(scene, { instanceId: 'figure' + i }))).join(''),
  )
  for (const sheet of ['figure', 'interactive'])
    await page.addStyleTag({ path: new URL(import.meta.resolve('relay-diagrams/' + sheet + '.css')).pathname })
  await page.addScriptTag({ content: player.outputFiles[0].text })
  await page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window)
    const players = [...document.querySelectorAll('figure')].map((f) => Relay.mount(f).value)
    window.run = async () => {
      const samples = new Map()
      window.requestAnimationFrame = (fn) =>
        raf((t) => {
          const start = performance.now()
          fn(t)
          document.body.getBoundingClientRect()
          samples.set(t, (samples.get(t) ?? 0) + performance.now() - start)
        })
      players.forEach((player) => player.replay())
      await new Promise((resolve) => {
        const done = () => (players.every((p) => p.snapshot().complete) ? resolve() : raf(done))
        raf(done)
      })
      window.requestAnimationFrame = raf
      const times = [...samples.values()].sort((a, b) => a - b)
      const stamps = [...samples.keys()]
      const intervals = stamps
        .slice(1)
        .map((t, i) => t - stamps[i])
        .sort((a, b) => a - b)
      const p95 = (arr) => arr[Math.ceil(0.95 * arr.length) - 1]
      return {
        frames: times.length,
        p95: p95(times),
        slowest: times.slice(-5),
        intervalP95: p95(intervals),
        maxGap: intervals.at(-1),
      }
    }
  })
  const report = {
    cpu: cpus()[0].model,
    browser: browser.version(),
    node: process.version,
    figures: ['rr', 'foreman'],
    runs: [],
  }
  for (let i = 0; i < 10; i++) {
    const run = await page.evaluate(() => window.run())
    console.log(i + 1, run.frames, run.p95)
    report.runs.push(run)
    writeFileSync(
      new URL('frames.json', import.meta.url),
      JSON.stringify(report, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v), 2) + '\n',
    )
  }
} finally {
  await browser.close()
}
