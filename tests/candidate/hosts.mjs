/**
 * Opens a Markdown document in each host of an unpacked candidate and reads back what that host shows.
 *
 * Every adapter's `diagrams()` returns `{ path, range, poster, theme, relations, transcript, owners,
 * diagnostics }` per diagram. A fence that a host reports instead of drawing has a null `path`.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { openCandidate } from '../../scripts/candidate/open.mjs'
import { installLibrary } from './install.mjs'
import { serve } from './serve.mjs'

const panelOrigin = 'http://relay-panel.test/'
const lineAt = (markdown, offset) => markdown.slice(0, offset).split(/\r\n|\n/).length

/** Returns the lines and text of every Mermaid fence, found without the product's own parser. */
export function fences(markdown) {
  return [...markdown.matchAll(/^```mermaid\r?\n[\s\S]*?^```/gm)].map(({ 0: text, index }) => ({
    text,
    range: { line: lineAt(markdown, index), endLine: lineAt(markdown, index + text.length) },
  }))
}

/**
 * Opens the candidate named by `RELAY_CANDIDATE` with a browser and a server for its web app.
 *
 * @throws When the candidate does not verify or the browser cannot start. Nothing is left running.
 */
export async function startSession() {
  const candidate = await openCandidate(process.env.RELAY_CANDIDATE ?? '.qa/candidate')
  let server, browser, consumer
  async function close() {
    await browser?.close()
    await server?.close()
    consumer?.close()
    await candidate.close()
  }
  try {
    server = await serve({ directory: candidate.web })
    browser = await chromium.launch()
  } catch (error) {
    await close()
    throw error
  }
  return {
    candidate,
    browser,
    url: server.url,
    /** Installs the library on first use, because only the remark build needs it. */
    consumer: () => (consumer ??= installLibrary(candidate.library)),
    close,
  }
}

/** Opens a page that fails the test if any script on it throws. */
export async function openPage(t, session, options) {
  const page = await session.browser.newPage({ viewport: { width: 1600, height: 900 }, ...options })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  t.after(async () => {
    await page.close()
    if (errors.length) throw new AggregateError(errors, 'The page threw: ' + errors.join('; '))
  })
  return page
}

/** Runs in the page. Reads every figure in an element, whether or not a player has started on it. */
export function readFigures(container) {
  const texts = (root, selector) => [...root.querySelectorAll(selector)].map((el) => el.textContent)
  return [...container.querySelectorAll('figure.relay-figure')].map((figure) => {
    const index = figure.closest('[data-relay-root]')?.querySelector(':scope > script[data-relay-index]')
    const view = index && JSON.parse(index.textContent).views.find((item) => item.figureId === figure.id)
    const preview = figure.querySelector('.relay-preview > strong')?.textContent.replace(/^Step \d+ of \d+ · /, '')
    return {
      title: view?.title,
      path: view?.path ?? 'diagram',
      poster: figure.querySelector('.relay-steps [aria-current]')?.title ?? preview ?? null,
      theme: figure.dataset.theme,
      relations: figure.querySelector('.relay-relations').textContent,
      transcript: [...figure.querySelectorAll('.relay-transcript > li')].map((step) => ({
        caption: step.querySelector('strong').textContent,
        events: texts(step, 'li'),
        outcome: texts(step, ':scope > p').join(''),
      })),
      owners: texts(figure, '.relay-holds > div, .relay-preview > div').filter((note) => note.includes(' holds ')),
    }
  })
}

/** Moves a connected diagram to one of its views through the outline. */
export async function visit(block, title) {
  await block.getByRole('button', { name: 'Explore system' }).click()
  await block.locator('.relay-outline').getByRole('button', { name: title, exact: true }).click()
  await block.getByRole('heading', { name: title, level: 3 }).waitFor()
}

/** Makes each diagram current in turn, because hosts show a source range only for the current one. */
async function currentDiagrams(article, readRange) {
  const diagrams = []
  for (const block of await article.locator('[data-relay-block]').all()) {
    for (const { title, ...diagram } of await block.evaluate(readFigures)) {
      if (title) await visit(block, title)
      else await block.locator('.relay-map').first().focus()
      diagrams.push({ ...diagram, range: await readRange(block) })
    }
  }
  return diagrams
}

/** Files each diagnostic under the diagram it names, or under its fence when the host drew nothing there. */
function withDiagnostics(markdown, diagrams, diagnostics) {
  const covers = (range, { line }) => range && range.line <= line && line <= range.endLine
  const stray = diagnostics.find((item) => !fences(markdown).some(({ range }) => covers(range, item)))
  if (stray) throw new Error(`The diagnostic "${stray.message}" names line ${stray.line}, which is outside every fence.`)
  const undrawn = { path: null, poster: null, theme: null, relations: null, transcript: null, owners: null }
  const failed = fences(markdown)
    .filter(({ range }) => !diagrams.some((diagram) => diagram.range?.line === range.line))
    .map(({ range }) => ({ ...undrawn, range }))
  return [...diagrams, ...failed]
    .map((diagram) => ({ ...diagram, diagnostics: diagnostics.filter((item) => covers(diagram.range, item)) }))
    .filter(({ path, diagnostics: found }) => path !== null || found.length)
}

async function downloaded(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()])
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') }
}

/** Opens the web app and returns its page with one adapter for Read and one for Playground. */
export async function openWeb(t, session, { theme = 'light' } = {}) {
  const page = await openPage(t, session, { permissions: ['clipboard-read', 'clipboard-write'] })
  await page.goto(session.url + '#read')
  await page.locator('#article .read-source').first().waitFor()
  if (theme === 'dark') {
    await page.getByRole('button', { name: 'Dark mode' }).click()
    await page.locator('#theme:enabled').waitFor()
  }
  return { page, read: readAdapter(page), playground: playgroundAdapter(page) }
}

function readAdapter(page) {
  const article = page.locator('#article')
  let opened
  async function readRange(block) {
    const label = await block.locator('xpath=following-sibling::*[1]').locator('summary').textContent()
    const [line, endLine] = label.match(/\d+/g).map(Number)
    return { line, endLine }
  }
  return {
    article,
    async open(markdown, name = 'article.md') {
      opened = markdown
      await page.locator('#file').setInputFiles({ name, mimeType: 'text/markdown', buffer: Buffer.from(markdown) })
      await page.locator('#filename').getByText(name, { exact: true }).waitFor()
      await page.locator('#notice').waitFor({ state: 'hidden' })
    },
    async diagrams() {
      await page.getByRole('link', { name: 'Read', exact: true }).click()
      const labels = await page.locator('#issues .read-issue').evaluateAll((cards) => cards.map((card) => card.firstChild.data))
      const diagnostics = labels.map((label) => {
        const [, line, column, message] = label.match(/^Line (\d+), column (\d+) · (.*)$/s)
        return { line: Number(line), column: Number(column), message }
      })
      return withDiagnostics(opened, await currentDiagrams(article, readRange), diagnostics)
    },
    download: () => downloaded(page, page.getByRole('button', { name: 'Download revised Markdown' })),
  }
}

function playgroundAdapter(page) {
  const get = (name) => page.locator(`[data-pg=${name}]`)
  const article = get('article')
  let pasted
  const settled = (state) => page.locator(`[data-pg=status][data-state=${state}]`).waitFor({ state: 'attached' })
  /** Clears the clipboard first, so an earlier copy cannot be mistaken for this one. */
  async function copied(button) {
    await page.evaluate(() => navigator.clipboard.writeText(''))
    await button.click()
    await page.waitForFunction(() => navigator.clipboard.readText().then(Boolean))
    return page.evaluate(() => navigator.clipboard.readText())
  }
  const copyView = async () => copied(get((await get('single').isVisible()) ? 'single' : 'copy'))
  /** Copying is off while any diagram is broken. The contents list still says where each one starts. */
  async function listedRange(block) {
    const labels = await get('jump').locator('option').filter({ hasText: /^Line \d+ · / }).allTextContents()
    const line = parseInt(labels[await block.getAttribute('data-relay-block')].slice('Line '.length))
    return fences(pasted).find(({ range }) => range.line === line).range
  }
  return {
    get,
    article,
    settled,
    copyView,
    copyWhole: () => copied(get('copy')),
    /** Replaces the whole draft from the clipboard, which is the path that keeps CRLF. */
    async paste(markdown, state = 'ready') {
      pasted = markdown
      await page.getByRole('link', { name: 'Playground' }).click()
      await page.evaluate((text) => navigator.clipboard.writeText(text), markdown)
      await get('input').focus()
      await page.keyboard.press('ControlOrMeta+a')
      await page.keyboard.press('ControlOrMeta+v')
      await settled(state)
    },
    async diagrams() {
      await page.getByRole('link', { name: 'Playground' }).click()
      const remaining = fences(pasted)
      const shown = await currentDiagrams(article, async (block) => {
        if (await get('copy').isDisabled()) return listedRange(block)
        const text = await copyView()
        return remaining.splice(remaining.findIndex((fence) => fence.text === text), 1)[0].range
      })
      const report = (await get('issues').isVisible())
        ? JSON.parse(await copied(page.getByRole('button', { name: 'Copy diagnostic JSON' }))).diagnostics
        : []
      const diagnostics = report.map(({ code, message, repair, range: { line, column } }) => ({
        line,
        column,
        message: message + ' ' + repair,
        code,
      }))
      return withDiagnostics(pasted, shown, diagnostics)
    },
    downloadSvg: () => downloaded(page, get('svg')),
    downloadMarkdown: () => downloaded(page, get('save')),
  }
}

/** Holds the text of one open editor, with positions reduced to what the extension reads. */
function editorDocument(initial) {
  let text = initial
  const positionAt = (offset) => ({ offset, line: lineAt(text, offset), column: offset - text.lastIndexOf('\n', offset - 1) })
  return {
    uri: 'file:///article.md',
    fileName: 'article.md',
    languageId: 'markdown',
    isClosed: false,
    version: 1,
    getText: () => text,
    positionAt,
    offsetAt: (position) => position.offset,
    replace(next) {
      text = next
      this.version++
    },
  }
}

/** Implements only the VS Code calls the packed extension makes, and records what a user would see. */
function editorApi({ document, theme, panel, saving }) {
  const seen = { saved: [], prompts: [], warnings: [], errors: [], problems: [], commands: new Map() }
  const editor = { document, selection: { active: document.positionAt(0) }, revealRange() {} }
  const nothing = () => ({ dispose() {} })
  const record = (list) => async (message) => void list.push(message)
  const api = {
    ColorThemeKind: { Light: 1, Dark: 2, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Range: class { constructor(start, end) { Object.assign(this, { start, end }) } },
    Selection: class { constructor(anchor, active) { Object.assign(this, { anchor, active }) } },
    Location: class {},
    DiagnosticRelatedInformation: class {},
    Diagnostic: class { constructor(range, message) { Object.assign(this, { range, message }) } },
    Uri: { joinPath: (base, name) => base + name + (name === 'media' ? '/' : '') },
    window: {
      activeTextEditor: editor,
      activeColorTheme: { kind: theme === 'dark' ? 2 : 1 },
      createWebviewPanel: () => panel,
      onDidChangeActiveColorTheme: nothing,
      onDidChangeActiveTextEditor: nothing,
      showTextDocument: async () => editor,
      showInformationMessage: async (message) => {
        seen.prompts.push(message)
        return 'Choose destination'
      },
      showSaveDialog: async () => {
        await saving.before?.()
        return { scheme: 'file', path: '/chosen.svg' }
      },
      showWarningMessage: record(seen.warnings),
      showErrorMessage: record(seen.errors),
    },
    workspace: {
      onDidChangeTextDocument(listener) {
        seen.changed = () => listener({ document, contentChanges: [{}] })
        return nothing()
      },
      onDidCloseTextDocument: nothing,
      fs: { writeFile: async (uri, bytes) => seen.saved.push(bytes.toString()) },
    },
    languages: {
      createDiagnosticCollection: () => ({
        ...nothing(),
        set: (uri, problems) => (seen.problems = problems),
        clear: () => (seen.problems = []),
      }),
      registerCodeActionsProvider: nothing,
    },
    commands: {
      registerCommand(name, run) {
        seen.commands.set(name, run)
        return nothing()
      },
    },
  }
  return { api, editor, seen }
}

/** Unpacks the VSIX and loads its host with the given VS Code API, the way the editor would. */
function activateExtension(vsix, api) {
  const directory = mkdtempSync(join(tmpdir(), 'relay-host-'))
  const context = { extensionPath: join(directory, 'extension'), extensionUri: panelOrigin, subscriptions: [] }
  function dispose() {
    for (const item of context.subscriptions.reverse()) item.dispose()
    rmSync(directory, { recursive: true, force: true })
  }
  execFileSync('unzip', ['-q', vsix, '-d', directory])
  mkdirSync(join(directory, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(directory, 'node_modules/vscode/index.js'), 'module.exports = globalThis.relayEditorApi')
  globalThis.relayEditorApi = api
  try {
    createRequire(import.meta.url)(join(context.extensionPath, 'host.cjs')).activate(context)
  } finally {
    delete globalThis.relayEditorApi
  }
  return { files: context.extensionPath, dispose }
}

/** Stands in for VS Code's webview panel, passing messages between the extension and a real page. */
function webviewPanel(page) {
  const finished = new Map()
  let receive, close, rendered
  const panel = {
    active: false,
    reveal() {},
    dispose: () => close(),
    onDidDispose(listener) {
      close = listener
      return { dispose() {} }
    },
    webview: {
      cspSource: panelOrigin,
      asWebviewUri: (uri) => uri,
      onDidReceiveMessage(listener) {
        receive = listener
        return { dispose() {} }
      },
      async postMessage(message) {
        await page.evaluate(deliver, message)
        if (message.op !== 'pending') rendered.resolve()
        return true
      },
    },
  }
  return {
    panel,
    /** Shows the panel's own HTML, script and styles from the unpacked extension. */
    async load(files) {
      await page.exposeFunction('sendToHost', async (message) => {
        await receive(message)
        finished.get(message.op)?.()
      })
      await page.addInitScript(() => (window.acquireVsCodeApi = () => ({ postMessage: window.sendToHost })))
      await page.route(panelOrigin + '**', (route) => {
        const { pathname } = new URL(route.request().url())
        if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: panel.webview.html })
        return route.fulfill({ path: join(files, pathname) })
      })
      await page.goto(panelOrigin)
    },
    /** Returns a promise for the next finished render. Call it before the change that causes one. */
    nextRender() {
      rendered = Promise.withResolvers()
      return rendered.promise
    },
    /** Presses a panel button and waits until the extension has finished acting on it. */
    async press(name, op) {
      const done = new Promise((resolve) => finished.set(op, resolve))
      await page.getByRole('button', { name, exact: true }).click()
      await done
    },
  }
}

/** Runs in the panel page. Resolves after the panel's own listener, which was added first. */
function deliver(message) {
  return new Promise((done) => {
    window.addEventListener('message', () => done(), { once: true })
    window.postMessage(message, '*')
  })
}

/** Opens Markdown in the packed extension, with its real panel page and compiler worker. */
export async function openExtension(t, session, markdown, { theme = 'light' } = {}) {
  let extension
  // Registered before the page's own cleanup, so the host stops posting before its panel closes.
  t.after(() => extension?.dispose())
  const page = await openPage(t, session)
  const document = editorDocument(markdown)
  const saving = {}
  const { panel, load, nextRender, press } = webviewPanel(page)
  const { api, editor, seen } = editorApi({ document, theme, panel, saving })
  t.after(() => {
    if (seen.errors.length) throw new Error('The extension reported: ' + seen.errors.join('; '))
  })
  extension = activateExtension(session.candidate.extension, api)
  const opened = nextRender()
  await seen.commands.get('relay.openSidePreview')()
  await load(extension.files)
  await opened

  const article = page.locator('main')
  async function revealedRange() {
    await press('Reveal source', 'reveal')
    const { line } = editor.selection.active
    return fences(document.getText()).find(({ range }) => range.line <= line && line <= range.endLine).range
  }
  return {
    article,
    document,
    seen,
    /** Runs `change` while the next save dialog is open. */
    whileSaving: (change) => (saving.before = change),
    async edit(text) {
      const updated = nextRender()
      document.replace(text)
      seen.changed()
      await updated
    },
    exportFromPanel: () => press('Export SVG', 'export'),
    /** Puts the cursor on `marker` and runs the export command with the editor focused. */
    async exportFromEditor(marker) {
      editor.selection = { active: document.positionAt(document.getText().indexOf(marker)) }
      await seen.commands.get('relay.exportSvg')()
    },
    async diagrams() {
      const diagnostics = seen.problems.map(({ range: { start }, message, code }) => ({
        line: start.line,
        column: start.column,
        message,
        code,
      }))
      return withDiagnostics(document.getText(), await currentDiagrams(article, revealedRange), diagnostics)
    },
  }
}

/** Collects where each published root came from. Only a connected diagram's first fence survives a build. */
function publishedRanges(ranges) {
  return () => function collect(node) {
    if (node.position && ['figure', 'section'].includes(node.tagName)) {
      const { start, end } = node.position
      ranges.push({ line: start.line, endLine: end.line })
    } else node.children?.forEach(collect)
  }
}

/** Builds Markdown with the installed remark plugin and reads the page with scripts disabled. */
export async function openRemark(t, session, markdown, { theme = 'light' } = {}) {
  const require = createRequire(join(session.consumer().project, 'package.json'))
  const load = (name) => import(require.resolve(name))
  const [{ unified }, parse, { remarkRelay }, rehype, stringify, { VFile }] = await Promise.all(
    ['unified', 'remark-parse', 'relay-diagrams/publish', 'remark-rehype', 'rehype-stringify', 'vfile'].map(load),
  )
  const file = new VFile(markdown)
  const ranges = []
  let failure
  try {
    await unified()
      .use(parse.default)
      .use(remarkRelay, { instanceId: 'article', plainFlowcharts: true, theme })
      .use(rehype.default)
      .use(publishedRanges(ranges))
      .use(stringify.default)
      .process(file)
  } catch (error) {
    // A strict build stops on a bad diagram and leaves its reason on the file. Anything else is a real crash.
    if (!file.messages.includes(error)) throw error
    failure = error
  }
  const page = await openPage(t, session, { javaScriptEnabled: false })
  if (!failure) await page.setContent(String(file))
  const diagnostics = file.messages.map(({ line, column, reason, ruleId }) => ({ line, column, message: reason, code: ruleId }))
  return {
    page,
    failure,
    async diagrams() {
      const shown = (await page.locator('body').evaluate(readFigures)).map(({ title, ...diagram }) => ({
        ...diagram,
        range: diagram.path.includes('.') ? null : ranges.shift(),
      }))
      return withDiagnostics(markdown, shown, diagnostics)
    },
  }
}
