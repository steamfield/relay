/** Run after npm run build. Compare Node output with a browser that imports the decoder alone. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { compile, prepare, renderFigure } from 'relay-diagrams'
import { compileDocument } from 'relay-diagrams/markdown'
import { encodeScene, decodeScene, encodeIndex } from 'relay-diagrams/payload'
import scene from './scene.json' with { type: 'json' }
import index from './index.json' with { type: 'json' }

function unwrap(result) {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
  return result.value
}
const read = (file) => readFileSync(file, 'utf8')
const bundle = await build({
  stdin: { contents: 'export {decodeScene, decodeIndex} from "relay-diagrams/payload"', resolveDir: process.cwd() },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  globalName: 'decoder',
  minify: true,
  metafile: true,
})
for (const file of Object.keys(bundle.metafile.inputs)) {
  assert.match(file, /^(dist\/(payload\/.*|story\/(account|writes|sample)\.js|contract\.js)|<stdin>)$/)
}
const bootstrap = bundle.outputFiles[0].text
const cost = (text) => [Buffer.byteLength(text), gzipSync(text).byteLength]
const bytes = { decoder: cost(bootstrap) }
const bodies = (file) => [...read(file).matchAll(/^```mermaid\n([\s\S]*?)^```/gm)].map((m) => m[1])
const names = ['checkout', 'rr', 'foreman', 'billing']
const fixtures = new Map([['fixture', unwrap(await compile(read('evidence/015/fixture.mmd')))]])
assert.deepEqual(fixtures.get('fixture'), scene)
for (const [i, body] of [bodies('Language.md')[0], ...bodies('Scenarios.md')].entries())
  fixtures.set(names[i], unwrap(await compile(body)))
for (const name of ['shop', 'platform']) {
  const [root] = unwrap(compileDocument(read('Examples/' + name + '.md'), { strict: true })).roots
  if (name === 'platform') assert.deepEqual(root.index, index)
  for (const view of root.views) fixtures.set(name + '/' + view.path, unwrap(await prepare(view)))
}
// Exercise the maximum node, step, phase and simultaneous-send counts together.
const chain = Array.from({ length: 23 }, (_, i) => 'n' + i + ' --> n' + (i + 1))
const commands = ['flowchart TB', ...chain, '%%@relay 1']
for (let i = 0; i < 40; i++) {
  commands.push('%%@step s' + i + ' "Step ' + i + '"')
  for (let j = 0; j < 4; j++) {
    if (j) commands.push('%%@then')
    for (let k = 0; k < 6; k++) commands.push('%%@send n' + k + ' -> n' + (k + 1))
    commands.push('%%@state n1 running "Step ' + i + ' phase ' + j + '"')
  }
}
fixtures.set('dense', unwrap(await compile(commands.join('\n'))))
const hostile = { ...scene, summary: '"</script><div id="injected">x</div><script>window.bad=true</script>&' }
fixtures.set('escaped', hostile)
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  await page.setContent('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'">')
  await page.evaluate(bootstrap)
  for (const [name, diagram] of fixtures) {
    const wire = unwrap(encodeScene(diagram))
    assert.deepEqual(unwrap(decodeScene(wire)), diagram)
    const figure = unwrap(renderFigure(diagram, { instanceId: 'host' }))
    const output = await page.evaluate(
      ({ figure, wire }) => {
        document.body.innerHTML = figure
        const root = document.querySelector('#host')
        const payload = root.querySelector('[data-relay-scene]')?.textContent ?? wire
        const before = root.outerHTML
        const decoded = decoder.decodeScene(payload, root.dataset.metrics)
        const mismatch = decoder.decodeScene(payload, 'unknown')
        return {
          decoded,
          mismatch,
          preserved: root.outerHTML === before,
          injected: !!document.querySelector('#injected'),
        }
      },
      { figure, wire },
    )
    assert.deepEqual(output, {
      decoded: { ok: true, value: diagram },
      mismatch: decodeScene(wire, 'unknown'),
      preserved: true,
      injected: false,
    })
    bytes[name] = cost(wire)
  }
  const wire = unwrap(encodeIndex(index))
  assert.deepEqual(await page.evaluate((text) => decoder.decodeIndex(text), wire), { ok: true, value: index })
  bytes.index = cost(wire)
  console.log(JSON.stringify({ browser: browser.version(), columns: ['raw', 'gzip'], bytes }, null, 2))
} finally {
  await browser.close()
}
