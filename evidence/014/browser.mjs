/** Compare exact public records in Node and a browser without a server. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { parse } from 'relay-diagrams/source'
import { compileDocument } from 'relay-diagrams/markdown'
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const read = (name) => readFileSync(new URL('../../' + name + '.md', import.meta.url), 'utf8')
const shop = read('Examples/shop')
const cases = {
  scenarios: read('Scenarios'),
  platform: read('Examples/platform'),
  shop,
  repeated: shop + '\n\nSecond system\n\n' + shop,
  broken: shop.replace('api[Charge API]', 'api[Charge API'),
  mixed: read('Examples/relay-walkthrough'),
  nested: '> - ~~~mermaid\r\n>   flowchart LR\r\n>   A[😀] --> B\r\n>   %%@relay 1\r\n>   ~~~\r\n',
}
const output = await build({
  stdin: {
    contents:
      "export {parse} from 'relay-diagrams/source';export {compileDocument} from 'relay-diagrams/markdown'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'browser',
  target: 'es2023',
  format: 'iife',
  globalName: 'relay',
  write: false,
})
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: output.outputFiles[0].text })
  const checks = {}
  for (const [name, source] of Object.entries(cases)) {
    const expected = compileDocument(source)
    assert.ok(expected.ok)
    const snapshot = JSON.parse(JSON.stringify(expected))
    for (const host of ['remark', 'markdown-it']) {
      const actual = await page.evaluate(
        ({ source, host }) => JSON.stringify(relay.compileDocument(source, { host })),
        { source, host },
      )
      snapshot.value.host = host
      assert.deepEqual(JSON.parse(actual), snapshot)
    }
    const bodies = snapshot.value.blocks.map((b) => b.body)
    const direct = await page.evaluate((bodies) => JSON.stringify(bodies.map((s) => relay.parse(s))), bodies)
    assert.equal(direct, JSON.stringify(bodies.map((s) => parse(s))))
    checks[name] = {
      input: digest(source),
      output: digest(snapshot),
      fences: snapshot.value.blocks.map((b) => [b.range.start, b.range.end, b.disposition]),
      paths: snapshot.value.roots.map((root) => root.views.map((view) => view.path)),
      diagnostics: snapshot.value.diagnostics.map((d) => [d.code, d.range.line, d.range.column]),
    }
  }
  console.log(JSON.stringify({ browser: browser.version(), node: process.version, checks }, null, 2))
} finally {
  await browser.close()
}
