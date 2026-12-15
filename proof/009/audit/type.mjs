/** Compare the same SVG before and after a late face load without changing layout. */
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { stage } from '../test/stage.mjs'
import { examples } from '../examples.mjs'

const folder = new URL('../../../evidence/009/', import.meta.url)
const faces = [400, 600].map((weight) => ({
  weight,
  bytes: readFileSync(
    new URL(
      '../../../experiments/002/node_modules/@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-' +
        weight +
        '-normal.woff2',
      import.meta.url,
    ),
  ).toString('base64'),
}))
const env = await stage()
const records = []
try {
  for (const width of [1120, 360, 320]) {
    for (const name of ['platform', 'rr', 'foreman', 'billing', 'shop', 'edited']) {
      const page = await env.browser.newPage({ viewport: { width, height: width === 1120 ? 850 : 640 } })
      page.setDefaultTimeout(8000)
      await page.goto(env.url + '/#' + (name === 'edited' ? 'shop' : name))
      await page.locator('#drawing svg').waitFor()
      if (name === 'edited') {
        await page
          .locator('#source')
          .fill(
            examples.billing.replace(
              'Monthly statement queue',
              'InternationalMonthlyStatementGenerationQueue 🧾 注文処理',
            ),
          )
        await page.locator('#render').click()
        await page.locator('#drawing svg').filter({ hasText: '注文' }).waitFor()
      }
      const figure = page.locator('relay-figure')
      const result = await figure.evaluate(
        async (host, { faces, defect }) => {
          const root = host.shadowRoot
          const svg = root.querySelector('svg.relay')
          const read = () => {
            const outside = []
            const lines = [...svg.querySelectorAll('text')].flatMap((t) => {
              const b = t.getBoundingClientRect()
              if (!b.width) return []
              const face = (t.closest('[data-node]')?.querySelector('.face') ?? svg).getBoundingClientRect()
              if (
                b.left < face.left - 0.5 ||
                b.right > face.right + 0.5 ||
                b.top < face.top - 0.5 ||
                b.bottom > face.bottom + 0.5
              )
                outside.push(t.textContent)
              return [{ text: t.textContent, w: b.width }]
            })
            return { lines, outside }
          }
          const system = read()
          const style = document.createElement('style')
          style.textContent = '.relay text{font-family:LateAtkinson,system-ui!important}'
          root.append(style)
          const missing = read()
          for (const { weight, bytes } of faces) {
            const font = new FontFace(
              'LateAtkinson',
              Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)),
              { weight: String(weight) },
            )
            document.fonts.add(await font.load())
          }
          await document.fonts.ready
          if (defect) style.textContent += '.relay text{font-size:80px!important}'
          const loaded = read()
          return {
            sameLines: [missing, loaded].every(
              (sample) =>
                JSON.stringify(sample.lines.map((l) => l.text)) ===
                JSON.stringify(system.lines.map((l) => l.text)),
            ),
            changed: loaded.lines.some((l, i) => l.w !== missing.lines[i].w),
            widestDelta: Math.max(...loaded.lines.map((l, i) => Math.abs(l.w - missing.lines[i].w))),
            system: system.outside,
            missing: missing.outside,
            loaded: loaded.outside,
          }
        },
        { faces, defect: process.env.NEGATIVE_CONTROL === '1' },
      )
      assert.deepEqual(
        [result.system, result.missing, result.loaded, result.sameLines, result.changed],
        [[], [], [], true, true],
        JSON.stringify({ width, name, result }),
      )
      if (width === 360)
        await figure.screenshot({
          path: new URL('screens/' + name + '-atkinson-360.png', folder).pathname,
          animations: 'disabled',
        })
      records.push({ width, name, ...result })
      await page.close()
    }
  }
  writeFileSync(new URL('type.json', folder), JSON.stringify(records, null, 2) + '\n')
  console.log('Verified', records.length, 'type comparisons')
} finally {
  await env.close()
}
