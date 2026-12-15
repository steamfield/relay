/** Measure the served worker against the same prepare() bundle on the main thread. */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { examples } from '../examples.mjs'
import { compileDocument } from '../source/document.mjs'
import { stage } from '../test/stage.mjs'
import { write, distribution, round } from './report.mjs'

async function prepareCases({ roots, worker }) {
  const frameGaps = []
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
  let last = await nextFrame()
  function record(t) {
    frameGaps.push(t - last)
    last = t
    requestAnimationFrame(record)
  }
  requestAnimationFrame(record)
  const start = performance.now()
  const thread = worker ? new Worker('/layout-worker.mjs', { type: 'module' }) : null
  const direct = worker ? null : await import('/direct.mjs')
  const importMs = thread ? null : performance.now() - start
  async function prepare() {
    if (direct) return direct.prepare(roots, 1088)
    return new Promise((resolve, reject) => {
      thread.onerror = (e) => reject(new Error(e.message))
      thread.onmessage = ({ data }) => (data.failure ? reject(new Error(data.failure)) : resolve(data.records))
      thread.postMessage({ roots, widths: [1088] })
    })
  }
  const runs = []
  let baseline
  for (let i = 0; i < 11; i++) {
    const begin = performance.now()
    const records = await prepare()
    const elapsed = performance.now() - begin
    const finished = performance.now() - start
    const geometry = records.map(({ geometry, error }) => {
      if (error) throw new Error(error.message)
      return geometry
    })
    if (i === 0) baseline = geometry
    if (JSON.stringify(geometry) !== JSON.stringify(baseline)) throw new Error('Geometry drift on warm repeat')
    runs.push({
      elapsed,
      finished,
      solves: geometry.map((g) => g.solves),
      slowestView: Math.max(...records.map((r) => r.ms)),
    })
  }
  thread?.terminate()
  await nextFrame()
  await nextFrame()
  return { importMs, runs, frameGaps, baseline }
}

async function measure(env, bundle, roots, worker) {
  const p = await env.browser.newPage()
  try {
    await p.route('**/direct.mjs', (route) => route.fulfill({ contentType: 'text/javascript', body: bundle }))
    await p.route('**/bench', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Timing</title>' }),
    )
    await p.goto(env.url + '/bench')
    const { baseline, importMs, runs, frameGaps } = await p.evaluate(prepareCases, { roots, worker })
    const [first, ...warm] = runs
    const timing = {
      importMs: worker ? null : round(importMs),
      coldIncludingImportMs: round(first.finished),
      solves: first.solves,
      warmMs: distribution(warm.map((r) => r.elapsed)),
      slowestViewMs: distribution(runs.map((r) => r.slowestView)),
      mainFrameGapMs: distribution(frameGaps),
    }
    return { baseline, timing }
  } finally {
    await p.close()
  }
}

const direct = await build({
  entryPoints: [fileURLToPath(new URL('../prepare.mjs', import.meta.url))],
  bundle: true,
  minify: true,
  write: false,
  platform: 'browser',
  format: 'esm',
  target: 'es2023',
})
const env = await stage()
try {
  const results = {}
  for (const name of ['shop', 'foreman', 'platform']) {
    const { roots } = compileDocument(examples[name], { strict: true })
    const onWorker = await measure(env, direct.outputFiles[0].text, roots, true)
    const onMain = await measure(env, direct.outputFiles[0].text, roots, false)
    assert.deepEqual(onWorker.baseline, onMain.baseline)
    results[name] = { worker: onWorker.timing, direct: onMain.timing }
    console.log(name, JSON.stringify(results[name]))
  }
  write('layout', { chromium: env.browser.version(), width: 1088, results })
} finally {
  await env.close()
}
