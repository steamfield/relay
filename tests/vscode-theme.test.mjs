/** Sets `relay.theme` in the packed extension, and looks at every place that draws. */
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import MarkdownIt from 'markdown-it'
import { chromium } from 'playwright-core'
import { extensionPath, launch, manifest } from './vscode-editor.mjs'

let browser
before(async () => { browser = await chromium.launch() })
after(() => browser?.close())

const deadline = { timeout: 30000 }
const markdown = '```mermaid\nflowchart LR\n  cart[Cart] --> pay[Payment]\n```\n'

/**
 * Starts the extension with a theme set. The stand-in for VS Code has no such setting, so this adds it and starts
 * the extension again.
 */
function start(t, { theme, colors, text = markdown } = {}) {
  const editor = launch(t, { markdown: text, colors, cursor: text.indexOf('cart') })
  for (const item of editor.context.subscriptions.splice(0)) item.dispose()
  const { workspace } = globalThis.relayEditorTest
  const { getConfiguration, onDidChangeConfiguration } = workspace
  const listeners = new Set()
  workspace.getConfiguration = (...scope) => {
    const settings = getConfiguration(...scope)
    return { get: (key) => (key === 'theme' ? theme : settings.get(key)) }
  }
  workspace.onDidChangeConfiguration = (listener) => {
    listeners.add(listener)
    const subscription = onDidChangeConfiguration(listener)
    return { dispose: () => { listeners.delete(listener); subscription.dispose() } }
  }
  editor.api = createRequire(import.meta.url)(join(extensionPath, manifest.main)).activate(editor.context)
  editor.setTheme = (next) => {
    theme = next
    for (const listener of listeners) listener({ affectsConfiguration: (name) => name === 'relay.theme' })
  }
  return editor
}

async function sidePreview(editor) {
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const rendered = () => panel.until((message) => message.op === 'render')
  const first = rendered()
  await panel.receive({ op: 'ready' })
  return { panel, rendered, first: await first }
}

/** Renders as VS Code's own Markdown preview does. */
function markdownHtml(editor) {
  const md = editor.api.extendMarkdownIt(new MarkdownIt())
  md.core.ruler.push('lines', ({ tokens }) => {
    for (const token of tokens) if (token.map) token.attrSet('data-line', String(token.map[0]))
  })
  return md.renderer.render(md.parse(markdown, {}), md.options, { currentDocument: editor.document.uri })
}

const types = { css: 'text/css', js: 'text/javascript', woff2: 'font/woff2' }
/** Opens a page that can read the extension's files at `/extension/`, and collects the fonts it asks for. */
async function open(t, html, prepare = () => {}) {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } })
  t.after(() => page.close())
  page.setDefaultTimeout(10000)
  const fonts = []
  page.on('request', (request) => request.resourceType() === 'font' && fonts.push(new URL(request.url()).pathname))
  await page.route('https://local.invalid/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: html })
    const body = readFileSync(join(extensionPath, pathname.replace('/extension/', '')))
    return route.fulfill({ contentType: types[pathname.split('.').at(-1)], body })
  })
  await prepare(page)
  await page.goto('https://local.invalid/')
  return { page, fonts }
}

const fontLoaded = (page, family) => page.waitForFunction((family) =>
  [...document.fonts].some((face) => face.family.includes(family) && face.status === 'loaded'), family)

/** The policy of VS Code 1.150's Markdown preview, with `'self'` as the place its files come from. */
const markdownPolicy = "default-src 'none'; img-src 'self' https: data:; media-src 'self' https: data:; " +
  "script-src 'nonce-n'; style-src 'self' 'unsafe-inline' https: data:; font-src 'self' https: data:"
const markdownPage = (body) => {
  const { 'markdown.previewScripts': [script], 'markdown.previewStyles': [style] } = manifest.contributes
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${markdownPolicy}">` +
    `<link rel="stylesheet" href="${join('/extension', style)}"><body data-vscode-theme-kind="vscode-light">` +
    `<div class="markdown-body">${body}</div><script nonce="n" src="${join('/extension', script)}"></script>`
}

test('the setting offers every theme by name, says what each looks like, and starts unset', () => {
  const setting = manifest.contributes.configuration.properties['relay.theme']
  const [name, own] = setting.anyOf
  assert.deepEqual(name.enum, ['switchboard', 'press', 'blueprint', 'transit', 'blocks'])
  assert.equal(new Set(name.enumDescriptions).size, 5)
  assert.equal('default' in setting, false)
  assert.deepEqual(own.required, ['from'])
  assert.equal(own.additionalProperties, false)
  assert.deepEqual(own.properties.from.enum, name.enum)
  assert.deepEqual(own.properties.corners.enum, ['square', 'small', 'soft'])
  assert.deepEqual(own.properties.line.enum, ['fine', 'regular', 'heavy'])
  assert.deepEqual(own.properties.links.enum, ['fine', 'regular', 'heavy', 'track'])
  assert.deepEqual(own.properties.font.enum, ['system', 'bitter', 'rubik'])
  assert.deepEqual(Object.keys(own.properties.colors.properties), ['light', 'dark', 'swatches'])
})

test('the side preview and the exported SVG follow the theme', deadline, async (t) => {
  // VS Code hands over an empty text while the setting is unset.
  const editor = start(t, { theme: '' })
  const { first, rendered } = await sidePreview(editor)
  assert.doesNotMatch(first.html, /data-print/)
  assert.deepEqual(first.findings, [])
  const next = rendered()
  editor.setTheme('blocks')
  assert.match((await next).html, /data-print="side"/)
  await editor.commands.get('relay.exportSvg')()
  assert.match(editor.outputs[0][1], /font-family="'Relay Rubik', system-ui, sans-serif"/)
})

test('the side preview shows the theme’s font', deadline, async (t) => {
  const { panel, first } = await sidePreview(start(t, { theme: 'press' }))
  const { page, fonts } = await open(t, panel.webview.html, (page) =>
    page.addInitScript(() => { window.acquireVsCodeApi = () => ({ postMessage() {} }) }))
  await page.evaluate((message) => window.postMessage(message, '*'), first)
  await fontLoaded(page, 'Relay Bitter')
  assert.deepEqual(fonts, ['/extension/media/bitter.woff2'])
})

test('Show All Views follows the theme and draws its words in its font', deadline, async (t) => {
  const editor = start(t)
  await editor.commands.get('relay.showAllViews')()
  const panel = editor.panels['relay.allViews']
  assert.doesNotMatch(await panel.until((html) => html.includes('<h1>')), /font-face/)
  const themed = panel.until((html) => html.includes('Relay%20Rubik'))
  editor.setTheme('blocks')
  const html = await themed
  const picture = async (change) => {
    const { page } = await open(t, change(html))
    await page.locator('img').evaluate((image) => image.decode())
    return page.locator('img').screenshot()
  }
  const shown = await picture((html) => html)
  const style = (css) => (html) => html.replace(/%3Cstyle%3E%40font-face.*?%3C%2Fstyle%3E/, encodeURIComponent(css))
  assert.notDeepEqual(shown, await picture(style('')), 'the words are in the system font')
  assert.notDeepEqual(shown, await picture(style('<style>text{display:none}</style>')), 'the words are missing')
})

test('VS Code’s own preview draws the theme in its font, and a change draws it again', deadline, async (t) => {
  const editor = start(t)
  const plain = await open(t, markdownPage(markdownHtml(editor)))
  await plain.page.locator('figure:not([data-print])').waitFor()
  editor.setTheme('press')
  assert.deepEqual(editor.executed, ['markdown.preview.refresh'])
  const { page, fonts } = await open(t, markdownPage(markdownHtml(editor)))
  await page.locator('figure[data-print=halftone]').waitFor()
  await fontLoaded(page, 'Relay Bitter')
  assert.deepEqual(fonts, ['/extension/media/bitter.woff2'])
  assert.deepEqual(plain.fonts, [])
})

for (const name of ['neon', 'dark'])
  test('a theme called ' + name + ' is refused by its setting, and the colors still count', deadline, async (t) => {
    const editor = start(t, { theme: name, colors: { light: { paper: '#fffaf2' }, dark: { paper: '#1b1524' } } })
    const { first } = await sidePreview(editor)
    assert.doesNotMatch(first.html, /data-print/)
    assert.match(first.html, /fill="#fffaf2"/)
    const refused = 'Check relay.theme. Relay has no theme with this name.'
    const repair = 'Choose one of switchboard, press, blueprint, transit, blocks.'
    assert.deepEqual(first.findings.map(({ message, repair }) => [message, repair]), [[refused, repair]])
    await editor.commands.get('relay.showAllViews')()
    const views = await editor.panels['relay.allViews'].until((html) => html.includes('<h1>'))
    assert.ok(views.includes(refused))
    assert.ok(views.includes('background:#fffaf2'))
    const { page } = await open(t, markdownPage(markdownHtml(editor)))
    await page.locator('figure:not([data-print]) [data-fill=paper][fill="#fffaf2"]').first().waitFor({ state: 'attached' })
  })

test('a color that can’t be used is left out, and the theme stays', deadline, async (t) => {
  const editor = start(t, { theme: 'transit', colors: { light: { store: 'var(--brand)' } } })
  const { first } = await sidePreview(editor)
  assert.match(first.html, /data-print="outline"/)
  assert.equal(first.findings.length, 1)
  assert.match(first.findings[0].message, /^Check relay\.colors\. .*light\.store/)
  const { page } = await open(t, markdownPage(markdownHtml(editor)))
  await page.locator('figure[data-print=outline]').waitFor()
})

test('a custom Press uses the bundled Rubik in all three previews and names it in exports', deadline, async (t) => {
  const theme = { from: 'press', corners: 'small', font: 'rubik', colors: { light: { store: '#ffd6a5' } } }
  const editor = start(t, { theme })
  const { panel, first } = await sidePreview(editor)
  const side = await open(t, panel.webview.html, (page) =>
    page.addInitScript(() => { window.acquireVsCodeApi = () => ({ postMessage() {} }) }))
  await side.page.evaluate((message) => window.postMessage(message, '*'), first)
  const preview = await open(t, markdownPage(markdownHtml(editor)))
  for (const { page, fonts } of [side, preview]) {
    await page.locator('figure[data-print=halftone]').waitFor()
    await fontLoaded(page, 'Relay Rubik')
    assert.deepEqual(fonts, ['/extension/media/rubik.woff2'])
    assert.match(await page.locator('figure').getAttribute('style'), /--relay-light-store:\s*#ffd6a5/)
  }
  await editor.commands.get('relay.showAllViews')()
  const html = await editor.panels['relay.allViews'].until((html) => html.includes('<h1>'))
  const svg = decodeURIComponent(html.match(/<img [^>]*src="([^"]+)"/)[1])
  assert.match(svg, /@font-face\{font-family:"Relay Rubik".*data:font\/woff2/)
  await editor.commands.get('relay.exportSvg')()
  assert.match(editor.outputs[0][1], /Relay Rubik/)
})

const styled = markdown.replace('Payment]', 'Payment]\n  style cart stroke:#636363\n  style pay stroke:#333333')

test('Show All Views reports each replaced stroke once in the chosen theme', deadline, async t => {
  const editor = start(t, { text: styled, theme: 'press' })
  await editor.commands.get('relay.showAllViews')()
  const html = await editor.panels['relay.allViews'].until(html => html.includes('<h1>'))
  assert.deepEqual(html.match(/replaced line color #\w+/g), ['replaced line color #333333'])
  const svg = decodeURIComponent(html.match(/<img [^>]*src="([^"]+)"/)[1])
  assert.match(svg, /--own-dark:#636363/)
  assert.match(svg, /--own-dark:#b9b9b5/)
})

test('Problems follows the theme and colors, leaving out warnings about the settings', deadline, async t => {
  const editor = start(t, { text: styled, theme: 'press' })
  async function strokes(change) {
    if (change) {
      editor.diagnostics.clear()
      change()
    }
    return (await editor.checked()).map(({ code, message }) => [code, message.match(/#\w+/)?.[0]])
  }
  const one = [['W_CONTRAST', '#333333']]
  const both = [['W_CONTRAST', '#636363'], ...one]
  assert.deepEqual(await strokes(), one)
  assert.deepEqual(await strokes(() => editor.setTheme('switchboard')), both)
  assert.deepEqual(await strokes(() => editor.setColors({ dark: { paper: '#111111' } })), one)
  assert.deepEqual(await strokes(() => editor.setTheme('neon')), one)
  assert.deepEqual(await strokes(() => editor.setColors({ light: { ink: 'invalid' } })), both)
})
