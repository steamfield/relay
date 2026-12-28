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
function start(t, { theme, colors } = {}) {
  const editor = launch(t, { markdown, colors, cursor: markdown.indexOf('cart') })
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
  assert.deepEqual(setting.enum, ['switchboard', 'press', 'blueprint', 'transit', 'blocks'])
  assert.equal(new Set(setting.enumDescriptions).size, 5)
  assert.equal('default' in setting, false)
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
