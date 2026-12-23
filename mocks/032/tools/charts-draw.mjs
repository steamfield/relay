/**
 * node mocks/032/tools/charts-draw.mjs <node_modules>: draws the chart mocks with the real Mermaid 13.0.0 and
 * writes mocks/032/charts/. Relay doesn't depend on Mermaid yet, so the folder is an install made elsewhere,
 * with @mermaid-js/mermaid-base, diagram-pie and diagram-xychart at 13.0.0. The pictures are kept here so the
 * mocks build without it. Disposable.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dark, light } from '../../../dist/render/ink.js'
import { contrast } from './colors.mjs'

const from = (name) => import(pathToFileURL(resolve(process.argv[2], '@mermaid-js', name, 'dist/index.js')))
const [{ createMermaid }, { pie }, { xychart }] = await Promise.all(['mermaid-base', 'diagram-pie', 'diagram-xychart'].map(from))
const out = fileURLToPath(new URL('../charts/', import.meta.url))
await mkdir(out, { recursive: true })

const mix = (a, b) => '#' + [1, 3, 5].map((i) => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')
/** Fills for a chart, in order. Dark gateway blue is too bright under light text, so charts use a deeper one. */
export const series = {
  light: [light.gateway, light.store, light.later, '#c9e08f', light.tint, '#f4a6a0'],
  dark: ['#4d59b8', dark.store, dark.later, '#4c6420', '#53655e', '#8c3a35'],
}

// Relay shows the title itself, above the figure, so it is left out of what Mermaid draws.
const calls = `pie showData
  "Late parcel" : 42
  "Wrong size" : 27
  "Card declined" : 19
  "Something else" : 12`
const orders = `xychart
  x-axis [Jan, Feb, Mar, Apr, May, Jun]
  y-axis "Orders a day" 0 --> 500
  bar "Orders a day" [180, 210, 260, 250, 340, 430]
  line "Goal" [200, 240, 280, 320, 360, 400]`

for (const [theme, p] of Object.entries({ light, dark })) {
  const fills = [...series[theme], ...series[theme].map((c) => mix(c, p.paper))]
  for (const c of fills) if (contrast(p.ink, c) < 4.5) throw new Error(`${theme} ${c}: ${contrast(p.ink, c)}`)
  for (const phone of [false, true]) {
    const size = phone ? 328 : 720
    const mermaid = createMermaid()
    await mermaid.registerPlugins([pie, xychart])
    const axis = { titleFontSize: 13, labelFontSize: 13, showTick: false, axisLineWidth: 1.25 }
    mermaid.initialize({
      theme: 'base',
      // The pie is always drawn 450 or more wide, so on a phone its text is set larger and the picture scaled down.
      pie: { legendPosition: phone ? 'bottom' : 'right', textPosition: 0.72 },
      // Mermaid sizes the values to the bars, under 12 px on a phone, and drops a legend that doesn't fit. Relay
      // leaves the values to the table there, and draws the legend itself at every width.
      xyChart: { width: size, height: phone ? 280 : 340, showDataLabel: !phone, showLegend: false, xAxis: axis, yAxis: { ...axis, showAxisLine: false } },
      themeVariables: {
        fontFamily: 'system-ui, sans-serif', background: p.paper, textColor: p.ink, primaryTextColor: p.ink,
        ...Object.fromEntries(fills.map((c, i) => [`pie${i + 1}`, c])),
        pieOpacity: 1, pieStrokeColor: p.stroke, pieStrokeWidth: 1.25, pieOuterStrokeWidth: 0, pieOuterStrokeColor: 'transparent',
        pieSectionTextColor: p.ink, pieSectionTextSize: phone ? 19 : 15, pieLegendTextColor: p.heading, pieLegendTextSize: phone ? 19 : 15, pieTitleTextColor: p.ink,
        // An outline of its own for each slice also outlines its square in the legend.
        ...Object.fromEntries(fills.map((_, i) => [`pieStroke${i + 1}`, p.stroke])), pieLegendStrokeWidth: 1.25,
        // These two have no name inside the xyChart section, and are ignored there without a warning.
        xyChartBarStrokeColor: p.stroke, xyChartBarStrokeWidth: 1.25,
        xyChart: {
          backgroundColor: p.paper, titleColor: p.ink, dataLabelColor: p.ink,
          xAxisLabelColor: p.muted, xAxisTitleColor: p.muted, xAxisTickColor: p.border, xAxisLineColor: p.border,
          yAxisLabelColor: p.muted, yAxisTitleColor: p.muted, yAxisTickColor: p.border, yAxisLineColor: p.border,
          // The palette is shared by bars and lines in the order they are written. A line needs a color that shows on paper.
          plotColorPalette: [fills[0], p.stroke].join(', '),
        },
      },
    })
    for (const [name, source] of Object.entries({ pie: calls, xy: orders })) {
      const { svg, warnings } = await mermaid.render('chart', source)
      if (warnings?.length) console.log(name, theme, warnings)
      await writeFile(`${out}${name}-${phone ? 'phone' : 'wide'}-${theme}.svg`, svg)
    }
  }
}
