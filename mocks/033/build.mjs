/** Builds the mocks: `npm run build && node mocks/033/build.mjs`. Needs Chromium from playwright-core. */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { compile, renderSvg } from '../../dist/core/index.js'
import { finish } from '../../dist/color/roles.js'
import { chart, map, shapes, still, talk } from './scenes.mjs'
import { themes } from './themes.mjs'

const here = import.meta.dirname
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1.5 })
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ path: join(here, 'restyle.js') })

  const out = {}
  const report = []
  for (const theme of themes) {
    const face = theme.file && `@font-face{font-family:"${theme.font}";font-weight:400 700;size-adjust:${theme.adjust ?? 100}%;src:url(data:font/woff2;base64,${readFileSync(join(here, `fonts/${theme.file}.woff2`)).toString('base64')})}`
    if (face) await page.addStyleTag({ content: face })
    const checked = finish(theme.colors)
    if (!checked.ok) throw new Error(JSON.stringify(checked.diagnostics))
    for (const warning of checked.value.warnings) report.push(`${theme.id}: ${warning.message}`)
    out[theme.id] = { face: face ?? '' }
    for (const [name, text, step] of [['map', map, 'timeout'], ['still', still], ['talk', talk], ['chart', chart], ['shapes', shapes]]) {
      const diagram = await compile(text)
      if (!diagram.ok) throw new Error(`${theme.id} ${name}: ${JSON.stringify(diagram.diagnostics)}`)
      for (const mode of ['light', 'dark']) {
        const drawn = renderSvg(diagram.value, { theme: mode, ...(name === 'still' && { layout: 'compact' }), ...(step && { step }), ...(theme.colors && { colors: theme.colors }) })
        if (!drawn.ok) throw new Error(`${theme.id} ${name}: ${JSON.stringify(drawn.diagnostics)}`)
        out[theme.id][name + mode] = await page.evaluate(({ svg, look, font, seed }) => {
          const host = document.createElement('div')
          document.body.append(host)
          host.innerHTML = svg.replaceAll('relay-title', 't' + seed).replaceAll('relay-desc', 'd' + seed)
          if (look !== 'switchboard') window.restyle(host, look, seed)
          if (font) host.querySelectorAll('[font-family]').forEach((el) => el.setAttribute('font-family', `"${font}", system-ui, sans-serif`))
          const markup = host.innerHTML
          host.remove()
          return markup
        }, { svg: drawn.value, look: theme.id, font: theme.font, seed: 1000 + themes.indexOf(theme) * 100 + ['map', 'still', 'talk', 'chart', 'shapes'].indexOf(name) * 10 + (mode === 'dark' ? 1 : 0) })
      }
    }
  }

  const styles = `*{box-sizing:border-box}body{margin:0;background:#fff;color:#16181d;font:16px/1.5 system-ui,sans-serif}
main{max-width:1120px;margin:0 auto;padding:40px 24px 80px}h1{font-size:28px;line-height:1.2;margin:0 0 8px}h2{font-size:19px;margin:48px 0 4px}
p{margin:0 0 20px;max-width:68ch}a{color:#1b46b8}.sheet{padding:28px;margin:0 -28px;overflow-x:auto}.sheet svg{display:block;max-width:100%;height:auto;margin:0 auto}
.dark{color-scheme:dark}.rest{display:grid;grid-template-columns:328px 1fr;gap:56px;align-items:start;margin-top:48px}.rest>div{display:grid;gap:40px}nav{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:32px}
@media(max-width:760px){.rest{grid-template-columns:1fr}.sheet{padding:16px;margin:0 -16px}main{padding:24px 16px}.sheet>svg{max-width:none}}`
  const document = (title, faces, body) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${faces}${styles}</style><main>${body}</main></html>\n`
  const papers = (theme, mode) => (theme.colors ? theme.colors[mode].paper : mode === 'dark' ? '#141b19' : '#ffffff')
  const nav = `<nav><a href="index.html">All themes</a>${themes.map((t) => `<a href="${t.id}.html">${t.name}</a>`).join('')}</nav>`
  for (const theme of themes) {
    const t = out[theme.id]
    const half = (mode) => `<div class="sheet ${mode}" style="background:${papers(theme, mode)}">${t['map' + mode]}
<div class="rest">${t['still' + mode]}<div>${t['talk' + mode]}${t['chart' + mode]}</div></div><div style="margin-top:48px">${t['shapes' + mode]}</div></div>`
    writeFileSync(join(here, theme.id + '.html'), document(`${theme.name} theme for Relay`, t.face, `${nav}<h1>${theme.name}</h1><p>${theme.about}</p>${half('light')}${half('dark')}`))
  }
  writeFileSync(join(here, 'index.html'), document('Themes for Relay', themes.map((t) => out[t.id].face).join(''),
    `<h1>One diagram in six looks</h1><p>The payment is waiting for the bank. Each theme has a page with the plain drawing, a sequence, a chart and dark mode.</p>` +
    themes.map((t) => `<h2><a href="${t.id}.html">${t.name}</a></h2><p>${t.about}</p>${out[t.id].maplight}`).join('')))

  for (const name of ['index', ...themes.map((t) => t.id)]) {
    await page.goto('file://' + join(here, name + '.html'))
    await page.evaluate(() => document.fonts.ready)
    await page.setViewportSize({ width: 1180, height: 900 })
    await page.screenshot({ path: join(here, 'pictures', name + '.png'), fullPage: true })
  }
  console.log(report.join('\n') || 'No contrast or color warnings.')
} finally {
  await browser.close()
}
