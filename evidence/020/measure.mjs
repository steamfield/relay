/** Exercise the static worker and real mounted article at the documented document limits. */
import { chromium, webkit } from 'playwright-core'
import { build } from 'esbuild'
import { webServer } from '../../scripts/web/server.mjs'
import { examples } from '../../scripts/demo/examples.mjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const server = webServer()
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + server.address().port + '/relay/'
const js = (
  await build({ entryPoints: ['relay-diagrams/reader'], bundle: true, globalName: 'Relay', write: false })
).outputFiles[0].text
const report = []
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      await page.route(url + 'measure.html', (r) =>
        r.fulfill({
          contentType: 'text/html',
          body: '<link rel="stylesheet" href="./reader.css"><main></main>',
        }),
      )
      await page.goto(url + 'measure.html')
      await page.addScriptTag({ content: js })
      const times = await page.evaluate(async (shop) => {
        const el = document.querySelector('main')
        const reader = Relay.mountReader(el, {
          worker: () => new Worker('./worker.js', { type: 'module' }),
        }).value
        const measured = async (source) => {
          const at = performance.now()
          const result = await reader.update(source)
          if (!result.ok) throw Error(JSON.stringify(result.diagnostics))
          return {
            ms: Math.round(performance.now() - at),
            status: result.value.report.status,
            roots: result.value.roots.length,
            bytes: new TextEncoder().encode(source).length,
          }
        }
        const cold = await measured(shop)
        const warm = await measured(shop.replace('orders[Orders]', 'orders[Purchases]'))
        const block =
          '~~~mermaid\n' + 'flowchart LR\n a --> b\n %%@relay 1\n %% '.padEnd(32768, 'x') + '\n~~~\n\n'
        const doc = block.repeat(50).padEnd(2097152, 'z')
        const full = await measured(doc)
        const mounted = el.querySelectorAll('figure.relay-figure').length
        const race = reader.update(doc.replace('a --> b', 'a --> c'))
        const repaired = await measured('# Current document')
        const superseded = (await race).diagnostics[0].code
        const visible = el.innerText.trim()
        reader.destroy()
        return { cold, warm, full, mounted, repaired, superseded, visible }
      }, examples.shop)
      assert.deepEqual(errors, [])
      assert.deepEqual(
        [
          times.cold.status,
          times.warm.status,
          times.full.status,
          times.full.roots,
          times.full.bytes,
          times.mounted,
          times.superseded,
          times.visible,
        ],
        ['valid', 'valid', 'valid', 50, 2097152, 50, 'E_CANCELLED', 'Current document'],
      )
      const result = { engine: engine.name(), version: browser.version(), ...times }
      console.log(result)
      report.push(result)
    } finally {
      await browser.close()
    }
  }
  writeFileSync(new URL('measure.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
} finally {
  server.close()
}
