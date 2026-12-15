/** Open each exported standalone SVG as an image document, including every settled step. */
import { chromium, webkit } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { examples } from '../../proof/009/examples.mjs'
import { compileDocument } from 'relay-diagrams/markdown'
import { layout } from 'relay-diagrams/layout'
import { prepare, renderSvg } from 'relay-diagrams'

function unwrap(result) {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics))
  return result.value
}

async function* exportsAtWidths() {
  for (const [name, markdown] of Object.entries(examples)) {
    if (['combined', 'duo'].includes(name)) continue
    const root = unwrap(compileDocument(markdown, { strict: true })).roots[0]
    for (const view of root.views) {
      const scene = unwrap(await prepare(view))
      const steps = [undefined, ...(scene.story?.steps ?? []).map((s) => s.id)]
      for (const slot of [1088, 688, 328, 288]) {
        const key = slot > 328 ? 'wide' : 'compact'
        const geometry = slot === 1088 || slot === 328 ? scene.layouts[key] : unwrap(await layout(view, slot))
        const drawing = { ...scene, layouts: { ...scene.layouts, [key]: geometry } }
        for (const step of steps) {
          const svg = unwrap(renderSvg(drawing, { layout: key, step }))
          yield { name, path: view.path, slot, step: step ?? 'poster', svg }
        }
      }
    }
  }
}

function observe() {
  const svg = document.documentElement
  const bounds = svg.getBoundingClientRect()
  const labels = [...svg.querySelectorAll('text')]
  const clipped = [],
    overlapping = []
  const measured = []
  for (const text of labels) {
    const box = text.getBoundingClientRect()
    const plate =
      text.closest('[data-node]')?.querySelector('.face') ?? text.closest('[data-group]')?.querySelector('rect')
    const r = plate?.getBoundingClientRect() ?? bounds
    if (
      box.left < r.left - 0.5 ||
      box.right > r.right + 0.5 ||
      box.top < r.top - 0.5 ||
      box.bottom > r.bottom + 0.5
    )
      clipped.push(text.textContent)
    for (const other of measured) {
      const { area: a } = other
      if (
        Math.min(a.right, box.right) - Math.max(a.left, box.left) > 1 &&
        Math.min(a.bottom, box.bottom) - Math.max(a.top, box.top) > 1
      )
        overlapping.push([text.textContent, other.text])
    }
    measured.push({ text: text.textContent, area: box })
  }
  const minPx = Math.min(...labels.map((t) => parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a))
  return { size: [bounds.width, bounds.height], minPx, clipped, overlapping }
}

const cases = []
for await (const entry of exportsAtWidths()) cases.push(entry)
for (const engine of process.argv.includes('--webkit') ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch()
  const errors = [],
    observations = []
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    cases.sort((a, b) => a.slot - b.slot)
    let width = 0
    for (const { svg, ...details } of cases) {
      if (width !== details.slot + 32) {
        width = details.slot + 32
        await page.setViewportSize({ width, height: width < 400 ? 640 : 840 })
      }
      await page.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
      const result = await page.evaluate(observe)
      observations.push({ ...details, ...result })
    }
    const report = { engine: engine.name(), version: browser.version(), errors, observations }
    writeFileSync(
      new URL('bounds-' + engine.name() + '.json', import.meta.url),
      JSON.stringify(report, null, 2) + '\n',
    )
    const failed = observations.filter(
      (r) =>
        r.clipped.length ||
        r.overlapping.length ||
        r.minPx < 12 ||
        (r.size[0] > r.slot && !(['platform', 'plain-platform'].includes(r.name) && !r.path.includes('.'))),
    )
    console.log(engine.name(), browser.version(), observations.length, 'checks', failed.length, 'failures')
    assert.deepEqual(errors, [])
    assert.deepEqual(failed, [])
  } finally {
    await browser.close()
  }
}
