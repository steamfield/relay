import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { compile, renderSvg, renderFigure } from '@steamfield/relay'
import { cases, value } from './fixtures.mjs'

const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')

test('the standalone browser compiler agrees with Node on geometry, text and every named SVG', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const built = await build({
    entryPoints: ['dist/core/index.js'],
    write: false,
    bundle: true,
    globalName: 'Relay',
    format: 'iife',
    platform: 'browser',
  })
  await page.addScriptTag({ content: built.outputFiles[0].text })
  for (const [name, source] of Object.entries(cases)) {
    const scene = value(await compile(source))
    const inBrowser = await page.evaluate(async (source) => {
      const result = await Relay.compile(source)
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
      window.scene = result.value
      return result.value
    }, source)
    assert.deepEqual(inBrowser, scene, name)
    for (const layout of ['compact', 'wide'])
      for (const theme of ['light', 'dark']) {
        for (const step of [undefined, ...(scene.story?.steps ?? []).map((s) => s.id)]) {
          const options = { theme, step, layout }
          const svg = value(renderSvg(scene, options))
          const actual = await page.evaluate((options) => Relay.renderSvg(window.scene, options), options)
          assert.equal(value(actual), svg, name + ' ' + JSON.stringify(options))
        }
      }
  }
})

test('two no-script figures adapt, expose one description per instance and print the poster', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({
    javaScriptEnabled: false,
    colorScheme: 'dark',
    viewport: { width: 360, height: 640 },
  })
  const view = value(await compile(cases.rr))
  const first = value(renderFigure(view, { instanceId: 'left' }))
  const second = value(renderFigure(view, { instanceId: 'right', theme: 'light' }))
  await page.setContent('<!doctype html><style>body{margin:0 16px}' + css + '</style>' + first + second)
  const check = () =>
    page.evaluate(() => ({
      ids: [...document.querySelectorAll('[id]')].map((e) => e.id),
      visible: [...document.querySelectorAll('svg')].filter((s) => s.clientWidth).map((s) => s.id),
      width: document.documentElement.scrollWidth,
      exposed: [...document.querySelectorAll('svg')].map((s) => s.getAttribute('aria-hidden')),
      colors: [...document.querySelectorAll('svg[data-layout=compact] > rect')].map(
        (e) => getComputedStyle(e).fill,
      ),
      slots: [...document.querySelectorAll('.relay-preview')].map(
        (s) => s.getBoundingClientRect().bottom - s.closest('figure').getBoundingClientRect().top < 240,
      ),
    }))
  const expected = {
    ids: ['left', 'left:wide', 'left:compact', 'right', 'right:wide', 'right:compact'],
    visible: ['left:compact', 'right:compact'],
    width: 360,
    exposed: Array(4).fill('true'),
    colors: ['rgb(20, 27, 25)', 'rgb(255, 255, 255)'],
    slots: [true, true],
  }
  assert.deepEqual(await check(), expected)
  assert.match(
    await page.locator('#left .relay-preview').innerText(),
    /Agent 1 holds m4-mini, m1-linux \(done\), m1-mini.*Your laptop · Waiting — Agent 2, Agent 3/s,
  )
  assert.deepEqual(
    await page.locator('#left .relay-transcript strong').allTextContents(),
    view.story.steps.map((s) => s.caption),
  )
  for (const width of [320, 720, 1120]) {
    await page.setViewportSize({ width, height: 800 })
    assert.deepEqual(await check(), {
      ...expected,
      width,
      ...(width >= 1120 ? { visible: ['left:wide', 'right:wide'] } : {}),
    })
  }
  await page.setViewportSize({ width: 360, height: 640 })
  await page.emulateMedia({ media: 'print' })
  assert.deepEqual((await check()).visible, ['left:wide', 'right:wide'])
  await page.emulateMedia({ media: 'screen' })
  assert.deepEqual(await check(), expected)
})

test('an offline SVG works as an image and retains readable labels without style attributes', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ offline: true })
  const scene = value(await compile(cases.foreman))
  const svg = value(renderSvg(scene, { theme: 'dark', step: 'held' }))
  await page.setContent(
    '<img src="data:image/svg+xml,' + encodeURIComponent(svg) + '">' + svg.replace(/ style="[^"]*"/g, ''),
  )
  const result = await page.evaluate(async () => {
    await document.images[0].decode()
    return {
      size: [document.images[0].naturalWidth, document.images[0].naturalHeight],
      waiting: [...document.querySelectorAll('text')]
        .filter((e) => e.textContent === 'Waiting')
        .map((e) => getComputedStyle(e).fill),
      messages: [...document.querySelectorAll('text')]
        .filter((e) => !e.closest('[data-node]'))
        .map((e) => [e.textContent, getComputedStyle(e).fontSize]),
      min: Math.min(
        ...[...document.querySelectorAll('[data-node] text')].map((e) =>
          parseFloat(getComputedStyle(e).fontSize),
        ),
      ),
    }
  })
  assert.deepEqual(result, {
    size: [scene.layouts.wide.width, 440],
    waiting: ['rgb(18, 24, 22)', 'rgb(18, 24, 22)'],
    messages: [
      ['Question', '12px'],
      ['Ask', '12px'],
      ['does work', '13px'],
      ['background work', '13px'],
    ],
    min: 13,
  })
})

test('an automatic figure in a dark page uses every color of the explicit dark theme', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ colorScheme: 'dark', viewport: { width: 1200, height: 800 } })
  for (const name of ['platform', 'billing']) {
    const view = value(await compile(cases[name]))
    const paints = async (theme) => {
      await page.setContent(
        '<style>' + css + '</style>' + value(renderFigure(view, { instanceId: 'figure', theme })),
      )
      return page
        .locator('[data-layout=wide] :is(rect,path,text,circle)')
        .evaluateAll((marks) =>
          marks.map((e) => [e.textContent, getComputedStyle(e).fill, getComputedStyle(e).stroke].join(' ')),
        )
    }
    const dark = await paints('dark')
    assert.ok(dark.some((paint) => paint.includes('rgb(140, 55, 104)')))
    assert.deepEqual(await paints('auto'), dark, name)
  }
})

test('text on a colored part and in a group keeps 4.5 to 1 contrast in both themes', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const nested =
    'flowchart TB\nsubgraph g[Storage]\na[(Orders)]\nb[(Users)]\nend\nsubgraph w[Work]\nq[Jobs]\nend\na --> q\n%%@relay 1\n%%@kind q queue\n%%@subtitle a "Postgres"\n%%@subtitle q "Kafka"'
  for (const source of [cases.platform, nested])
    for (const theme of ['light', 'dark']) {
      await page.setContent(value(renderSvg(value(await compile(source)), { theme })))
      const worst = await page.evaluate(() => {
        const light = (color) => {
          const [r, g, b] = color
            .match(/[\d.]+/g)
            .map((v) => v / 255)
            .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05
        }
        const fill = (e) => getComputedStyle(e).fill
        const pairs = [...document.querySelectorAll('[data-node],[data-group]')].flatMap((part) => {
          const slab = part.querySelector('.slab'),
            face = part.querySelector('.face')
          // A dark plate is drawn over its slab, so its text never touches the color.
          const covered = slab?.nextElementSibling === face
          const under = [covered ? null : slab, face].filter((e) => e && fill(e) !== 'none')
          return [...part.querySelectorAll('text')].flatMap((label) =>
            under.map((e) => {
              const [a, b] = [light(fill(label)), light(fill(e))]
              return { text: label.textContent, ratio: Math.max(a, b) / Math.min(a, b) }
            }),
          )
        })
        return pairs.sort((a, b) => a.ratio - b.ratio)[0]
      })
      assert.ok(worst.ratio >= 4.5, theme + ' ' + JSON.stringify(worst))
    }
})

test('the legend stays inside a phone figure and a very narrow drawing', async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } })
  for (const [name, source] of [
    ['billing', cases.billing],
    ['narrow', 'flowchart TB\na[A] --> b[(B)]\n%%@relay 1\n%%@kind a external'],
  ]) {
    const figure = value(renderFigure(value(await compile(source)), { instanceId: 'figure' }))
    await page.setContent('<style>body{margin:0 16px}' + css + '</style>' + figure)
    const { spill, count } = await page.locator('.relay-map svg:visible').evaluate((svg) => {
      const edge = svg.getBoundingClientRect()
      const marks = [...svg.querySelectorAll('[data-legend] text')].map((e) => e.getBoundingClientRect())
      return {
        count: marks.length,
        spill: marks.filter((b) => b.left < edge.left || b.right > edge.right || b.bottom > edge.bottom).length,
      }
    })
    assert.ok(count >= 2, name)
    assert.equal(spill, 0, name)
  }
})
