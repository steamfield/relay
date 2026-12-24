/** Cases where drawing the prepared colors takes a different path from a plain part. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { compile } from '@steamfield/relay'
import { prepareDocument } from '@steamfield/relay/publish'
import { renderFigure, renderSvg } from '@steamfield/relay/render'
import { dark, light, ratio } from './palettes.mjs'
import { value } from './fixtures.mjs'
import { scene } from './nested-fixtures.mjs'

test('a note shows its own fill, folded outline and name', async () => {
  const view = value(await compile('flowchart LR\na -.- n@{ shape: note, label: "Keep a year" }'))
  const note = structuredClone(view)
  const shade = color => ({ light: color, dark: color })
  note.nodes[1].paint = { fill: shade('#800000'), line: shade('#445566'), text: shade('#ffffff') }
  const svg = value(renderSvg(note))
  assert.match(svg, /<path [^>]*fill="#800000"/)
  assert.equal(svg.match(/stroke="#445566"/g)?.length, 2)
  assert.match(svg, /<text [^>]*fill="#ffffff"[^>]*>Keep a year<\/text>/)
})

test('repainting a malformed style table returns a payload error', () => {
  const output = renderSvg({ ...scene, styles: {} }, { colors: {} })
  assert.equal(output.ok, false)
  assert.deepEqual(output.diagnostics.map(d => d.code), ['E_PAYLOAD'])
})

// Relay's own links and headings in each mode.
const inks = { light: { link: '#36443e', heading: '#3b4843' }, dark: { link: '#a9bbb2', heading: '#d4e0da' } }
for (const [area, source] of [
  ['a rect', (color) => `sequenceDiagram\nrect ${color}\na->>b: Pay\nend`],
  ['a sequence box', (color) => `sequenceDiagram\nbox ${color} Team\nparticipant a\nend\na->>b: Pay`],
  ['a group', (color) => `flowchart LR\nsubgraph team[Team]\na --> b\nend\nstyle team fill:${color}`],
])
  for (const color of ['blue', 'lavender', 'gray'])
    test(`links and words can be read on ${area} in ${color}, in both modes`, async () => {
      const view = value(await compile(source(color)))
      for (const theme of ['light', 'dark']) {
        const [, fill] = /fill="(#\w{6})" data-fill="own"/.exec(value(renderSvg(view, { theme })))
        assert.ok(ratio(inks[theme].link, fill) >= 3, `${theme} link on ${fill}`)
        assert.ok(ratio(inks[theme].heading, fill) >= 4.5, `${theme} heading on ${fill}`)
      }
    })

test('the legend explains a class that only colors words, with words in that color', async () => {
  const source = 'flowchart LR\na:::hot --> b\nclassDef hot color:#aa1111\n%%@relay 1\n%%@legend hot "Down"'
  const [, key] = value(renderSvg(value(await compile(source)))).split('data-legend')
  assert.match(key, /<text [^>]*fill="#aa1111"[^>]*>Aa</)
  assert.match(key, />Down</)
})

test('the count inside a queue can be read when only its name has a color', async () => {
  const markdown = '```mermaid\nflowchart TB\nmermaid q {\nflowchart TB\nx --> y\n}\nstyle q color:#111111\n%%@relay 1\n%%@kind q queue\n```'
  const { scene } = value(await prepareDocument(markdown)).roots[0].views[0]
  for (const theme of ['light', 'dark']) {
    const [, ink] = /<text [^>]*fill="(#\w{6})"[^>]*>2 inside/.exec(value(renderSvg(scene, { theme })))
    assert.ok(ratio(ink, { light, dark }[theme].later) >= 4.5, `${ink} in ${theme}`)
  }
})

test('forced colors keep the name of a painted gateway apart from its plate', async () => {
  const source = 'flowchart LR\na[API] --> b\nstyle a fill:#fee000,color:#ffffff\n%%@relay 1\n%%@kind a gateway'
  const html = value(renderFigure(value(await compile(source)), { instanceId: 'api' }))
  const css = readFileSync(new URL(import.meta.resolve('@steamfield/relay/figure.css')), 'utf8')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.setContent('<style>' + css + '</style>' + html)
    await page.emulateMedia({ forcedColors: 'active' })
    const { fills, system } = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.cssText = 'color: CanvasText; background: Canvas'
      const { color, backgroundColor } = getComputedStyle(probe)
      const painted = document.querySelectorAll('[data-layout="wide"] [data-node="a"] [data-fill]')
      return {
        fills: [...painted].map((el) => [el.localName === 'text', getComputedStyle(el).fill]),
        system: { text: color, face: backgroundColor },
      }
    })
    const of = (isText) => [...new Set(fills.filter(([text]) => text === isText).map(([, fill]) => fill))]
    assert.deepEqual({ text: of(true), face: of(false) }, { text: [system.text], face: [system.face] })
  } finally {
    await browser.close()
  }
})
