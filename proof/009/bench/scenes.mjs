/** Compare compiled writes, expanded snapshots, and prepared geometry costs. */
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { sample } from '../../../experiments/004/sample.mjs'
import { examples } from '../examples.mjs'
import { compileDocument } from '../source/document.mjs'
import { prepare } from '../prepare.mjs'
import { distribution, sizes, round, write } from './report.mjs'

function scale(writes) {
  const ids = Array.from({ length: 24 }, (_, i) => 'n' + i)
  const lines = ['flowchart LR', ids.join(' --> '), '%%@relay 1', '%%@poster s0']
  for (let i = 0; i < 160; i++) {
    const node = i % 23
    lines.push(i % 4 ? '%%@then' : '%%@step s' + i / 4 + ' "Round ' + i / 4 + '"')
    lines.push('%%@send ' + ids[node] + ' -> ' + ids[node + 1])
    for (let j = 0; j < writes; j++) {
      const target = ids[(node + 1 + j) % 24]
      const state = (i + j) % 3 === 0 ? 'waiting' : 'running'
      lines.push('%%@state ' + target + ' ' + state + ' "Phase ' + i + ' part ' + j + '"')
    }
  }
  return '~~~mermaid\n' + lines.join('\n') + '\n~~~'
}

function snapshots(story) {
  const copy = structuredClone(story)
  copy.format = 'snapshots'
  for (const step of copy.steps) {
    const facts = structuredClone(step.checkpoint)
    for (const phase of step.timed) {
      for (const [id, field, value, detail] of phase.writes) {
        facts[id][field] = value
        if (field === 'state') facts[id].detail = detail
      }
      phase.after = structuredClone(facts)
      delete phase.writes
    }
  }
  return copy
}

function compare(story) {
  const writes = JSON.parse(JSON.stringify(story))
  const expanded = snapshots(story)
  const times = story.steps.flatMap((s) => s.timed.flatMap((p) => [p.arrive - 1, p.arrive, p.arrive + 1]))
  if (process.env.NEGATIVE_CONTROL === '1') writes.steps[0].timed[0].writes.splice(0)
  for (const t of times.reverse()) assert.deepEqual(sample(writes, t), sample(expanded, t), 'seek ' + t + 'ms')
  return { probes: times.length, checkpoints: payload(writes), snapshots: payload(expanded) }
}

function elapsed(fn, count) {
  return distribution(
    Array.from({ length: count }, () => {
      const then = performance.now()
      fn()
      return performance.now() - then
    }),
  )
}

function payload(input) {
  const raw = JSON.stringify(input)
  const samples = Math.max(8, Math.min(256, Math.ceil(2000000 / raw.length)))
  const parse = elapsed(() => JSON.parse(raw), 30)
  global.gc()
  const initial = process.memoryUsage().heapUsed
  const copies = Array.from({ length: samples }, () => JSON.parse(raw))
  global.gc()
  const decoded = round((process.memoryUsage().heapUsed - initial) / samples)
  assert.equal(copies.at(-1).constructor, input.constructor)
  return { ...sizes(raw), parse, decodedHeapEstimate: decoded }
}

async function bundle(file) {
  const built = await build({
    entryPoints: [fileURLToPath(new URL('../' + file, import.meta.url))],
    bundle: true,
    minify: true,
    write: false,
    format: 'esm',
    target: 'es2023',
    platform: 'browser',
    metafile: true,
    plugins: [
      {
        name: 'preview',
        setup(builder) {
          const map = {
            clock: '../../poc/public/clock.mjs',
            motion: '../../poc/public/motion.mjs',
            sample: '../../../experiments/004/sample.mjs',
          }
          builder.onResolve({ filter: /^\.\/(clock|sample|motion)\.mjs$/ }, (args) => ({
            path: fileURLToPath(new URL(map[args.path.slice(2, -4)], import.meta.url)),
          }))
        },
      },
    ],
  })
  const imports = Object.keys(built.metafile.inputs)
  if (file.startsWith('public/'))
    assert.ok(imports.every((p) => !p.includes('elkjs/') && !p.includes('geometry/') && !p.includes('source/')))
  return { ...sizes(Buffer.from(built.outputFiles[0].contents)), imports }
}

assert.ok(global.gc, 'Run node --expose-gc bench/scenes.mjs')
const results = {}
for (const [name, source] of Object.entries({
  shop: examples.shop,
  rr: examples.rr,
  foreman: examples.foreman,
  billing: examples.billing,
  checkout: examples.checkout,
  scale1: scale(1),
  scale4: scale(4),
})) {
  const { roots } = compileDocument(source, { strict: true })
  const story = roots[0].views[0].story
  const result = {
    sourceBytes: Buffer.byteLength(source),
    warmCompile: elapsed(() => compileDocument(source, { strict: true }), 20),
    ...compare(story),
  }
  if (!name.startsWith('scale')) {
    const layouts = []
    for (const width of [1088, 688, 328, 288]) {
      const records = await prepare(roots, width)
      for (const { path, geometry, error } of records) {
        assert.ok(geometry, name + ' ' + width + ' ' + path + ': ' + error?.message)
        layouts.push({ width, path, geometry })
      }
    }
    result.layouts = payload(layouts)
  }
  results[name] = result
  console.log(name, result.probes, result.checkpoints.gzip, result.snapshots.gzip)
}
const bundles = {}
for (const entry of ['public/controls.mjs', 'public/explorer.mjs', 'worker.mjs'])
  bundles[entry] = await bundle(entry)
const markup = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').match(
  /<template[\s\S]*?<\/template>/,
)[0]
write('scenes', { results, bundles, figureTemplate: sizes(markup) })
