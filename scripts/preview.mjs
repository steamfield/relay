/** A local gallery of fixed, precompiled documents. All interactions are ordinary links. */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { compile, prepare, renderFigure, renderSvg } from '@steamfield/relay'
import { compileDocument } from '@steamfield/relay/markdown'
import { cases, document, value } from '../tests/fixtures.mjs'
import { escape } from '../dist/render/ink.js'

const files = new Map()
for (const [key, source] of Object.entries(cases)) {
  if (key === 'platform' || key === 'shop') {
    const doc = value(compileDocument(document('Examples/' + key), { strict: true }))
    for (const [i, view] of doc.roots[0].views.entries()) {
      const name = i ? key + '-' + view.path.split('.').slice(1).join('-') : key
      files.set(name, { source: doc.blocks[i].body, scene: value(await prepare(view)), family: key })
    }
  } else files.set(key, { source, scene: value(await compile(source)), family: key })
}
const examples = {
  rr: 'rr',
  foreman: 'Foreman',
  checkout: 'Checkout',
  billing: 'Billing',
  platform: 'Platform',
  shop: 'Shop',
  'plain-checkout': 'Plain checkout',
  'plain-billing': 'Plain billing',
  podcast: 'Podcast',
}
const css =
  readFileSync(new URL('preview.css', import.meta.url), 'utf8') +
  readFileSync(new URL('../dist/render/figure.css', import.meta.url), 'utf8')
function gallery(params, svgOnly) {
  const key = params.get('case') || 'rr'
  const entry = files.get(key)
  if (!entry) return
  const { scene, source, family } = entry
  const auto=!params.has('layout')
  const layout = params.get('layout') || 'wide',
    theme = params.get('theme') || 'light'
  const step = params.get('step') || undefined
  if (!['compact', 'wide'].includes(layout) || !['dark', 'light'].includes(theme)) return
  const svg = renderSvg(scene, { theme, layout, step })
  if (!svg.ok) return
  if (svgOnly) return svg.value
  const article = params.has('article')
  const url = (patch) => {
    const query = new URLSearchParams({
      case: key,
      theme,
      ...(auto?{}:{layout}),
      ...(step ? { step } : {}),
      ...(article ? { article: '1' } : {}),
    })
    for (const [k, v] of Object.entries(patch)) v ? query.set(k, v) : query.delete(k)
    return '?' + escape(query.toString())
  }
  const link = (label, patch, active) =>
    `<a href="${url(patch)}" ${active ? 'aria-current="page"' : ''}>${escape(label)}</a>`
  const nav = Object.entries(examples)
    .map(([k, label]) => link(label, { case: k, step: null }, k === family))
    .join('')
  const views = [...files].filter(([, e]) => e.family === family)
  const path =
    views.length > 1
      ? '<nav class="pills">' +
        views.map(([id, e]) => link(e.scene.title, { case: id, step: null }, key === id)).join('') +
        '</nav>'
      : ''
  const selected = scene.story?.steps.find((s) => (step ? s.id === step : s.settleAt === scene.story.poster))
  const steps =
    selected && !article
      ? '<nav class="pills">' +
        scene.story.steps.map((s, i) => link(i + 1 + ' · ' + s.id, { step: s.id }, selected === s)).join('') +
        '</nav>'
      : ''
  const pathToSvg = '/diagram.svg' + url({ article: null,layout })
  const mobile='/diagram.svg'+url({article:null,layout:'compact'})
  const compact=auto?`<source media="(max-width: 800px)" srcset="${mobile}">`:''
  const preview = article
    ? value(renderFigure(scene, { instanceId: 'example', theme }))
    : `<section class="sheet"><picture>${compact}<img src="${pathToSvg}" alt="${escape(selected?.caption || scene.title || examples[key])}"></picture></section>`
  const details = scene.transcript.find((line) => line.id === selected?.id)
  const note =
    details && !article
      ? `<section class="note"><h2>${escape(details.caption)}</h2>${details.events.map((event) => `<div>${escape(event)}</div>`).join('')}</section>`
      : ''
  return `<!doctype html><html lang="en" data-ink="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Relay · ${examples[family]}</title><link rel="stylesheet" href="/gallery.css"></head>
  <body><header><div><b>Relay</b><nav>${nav}</nav></div></header>
  <main><div class="toolbar"><nav>${link('SVG', { article: null }, !article)}${link('Article', { article: '1', step: null }, article)}</nav>
  <nav>${article ? '' : link('Wide', { layout: 'wide' }, !auto&&layout === 'wide') + link('Compact', { layout: 'compact' }, !auto&&layout === 'compact')}
  ${link(theme === 'light' ? 'Dark mode' : 'Light mode', { theme: theme === 'light' ? 'dark' : 'light' }, false)}
  ${auto?`<a class="mobile-file" href="${mobile}" download="${key}.svg">Save SVG ↓</a>`:''}<a class="${auto?'desktop-file':''}" href="${pathToSvg}" download="${key}.svg">Save SVG ↓</a></nav></div>
  ${path}${steps}${preview}${note}
  <details><summary>Source</summary><pre>${escape(source)}</pre></details></main></body></html>`
}

function serve(req, res) {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'self'; img-src 'self'; frame-ancestors 'none'",
  )
  if (req.url?.startsWith('/diagram.svg?')) res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
  res.setHeader('Cache-Control', 'no-store')
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? ''))
    return res.writeHead(403).end()
  if(!req.url?.startsWith('/'))return res.writeHead(400).end('Expected a local path')
  const { pathname, searchParams } = new URL('http://localhost'+req.url)
  const svg = pathname === '/diagram.svg'
  const content =
    pathname === '/gallery.css' ? css : pathname === '/' || svg ? gallery(searchParams, svg) : null
  if (!content) return res.writeHead(404).end('Unknown example or option')
  const type = svg ? 'image/svg+xml' : pathname === '/' ? 'text/html' : 'text/css'
  res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(content)
}
for (const host of ['127.0.0.1', '::1'])
  createServer(serve).listen(4321, host, () => console.log('Relay preview ready on', host, 4321))
