import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { renamePart } from '@steamfield/relay/author'
import { compileDocument } from '@steamfield/relay/markdown'
import { renderMarkdown } from '@steamfield/relay/reader'
import { renderSvg } from '@steamfield/relay/render'
import { validateDocument } from '@steamfield/relay/validate'
import { value } from './fixtures.mjs'
import { panelTarget, cursorTarget, revised } from '../apps/vscode/src/protocol.mjs'

const shop = readFileSync('Examples/shop.md', 'utf8')
const mixed = readFileSync('Examples/relay-walkthrough.md', 'utf8')
const article = (await renderMarkdown(shop)).value
const ticket = { uri: 'file:///shop.md', version: 3, panel: 'abc', generation: 2 }
const result = { ticket, views: article.roots.map((root) => root.views), findings: [] }
const retry = { op: 'export', root: 0, path: 'shop.payments.retry', step: 'attempt', ticket }

test('editor and panel select separate diagrams without crossing the selected fence', () => {
  const root = cursorTarget(result, shop.indexOf('orders[Orders]'))
  const button = panelTarget(result, retry)
  assert.deepEqual(root, article.roots[0].views[0])
  assert.deepEqual(button, { op: 'export', step: 'attempt', view: article.roots[0].views[2] })
  assert.equal(cursorTarget(result, root.range.end), undefined)
  assert.equal(cursorTarget(result, 0), undefined)
})

test('wrong document, stale generation, closed panel and unknown targets give no panel action', () => {
  for (const patch of [{ uri: 'file:///copy.md' }, { version: 2 }, { panel: 'closed' }, { generation: 1 }]) {
    assert.equal(
      panelTarget(result, { ...retry, ticket: { ...ticket, ...patch } }),
      undefined,
      JSON.stringify(patch),
    )
  }
  for (const patch of [
    { op: 'writeFile' },
    { op: 'command' },
    { path: 'shop.payments' },
    { step: 'unknown' },
    { step: 42 },
    { root: '0' },
    { root: -1 },
    { root: 3 },
    { path: 'shop.secret' },
    { op: 'problem', index: 5 },
  ]) {
    assert.equal(panelTarget(result, { ...retry, ...patch }), undefined, JSON.stringify(patch))
  }
  for (const input of [null, {}, undefined, 0, '', []]) assert.equal(panelTarget(result, input), undefined)
})

test('source reveal and token repair stay inside the validated original UTF-16 range', () => {
  const markdown = '🍏\r\n\r\n' + mixed.replaceAll('\n', '\r\n')
  const broken = markdown.replace(' -> provider "Busy"', ' -> provder "Busy"')
  const findings = validateDocument(broken).value.diagnostics
  const action = panelTarget({ ...result, findings }, { op: 'problem', ticket, index: 0 })
  assert.deepEqual(action, { op: 'reveal', range: findings[0].range })
  assert.equal(broken.slice(action.range.start, action.range.end), 'provder')
  assert.equal(revised(broken, findings[0], 'provider'), markdown)
  assert.equal(revised(markdown, findings[0], 'provider'), undefined)
  assert.equal(revised(broken, findings[0], 'provider\n```'), undefined)
})

/** Installs the packed extension once. Each test then starts it against a narrow stand-in for VS Code. */
let dir, extensionPath, manifest
before(() => {
  dir = mkdtempSync(join(tmpdir(), 'relay-vsix-check-'))
  extensionPath = join(dir, 'extension')
  const archive = join(dir, 'host.vsix')
  execFileSync(process.execPath, ['apps/vscode/build.mjs', archive])
  execFileSync('unzip', ['-q', archive, '-d', dir])
  manifest = JSON.parse(readFileSync(join(extensionPath, 'package.json')))
  mkdirSync(join(dir, 'node_modules/vscode'), { recursive: true })
  writeFileSync(join(dir, 'node_modules/vscode/index.js'), 'module.exports=globalThis.relayEditorTest')
})
after(() => {
  delete globalThis.relayEditorTest
  rmSync(dir, { recursive: true, force: true })
})

/** A panel that records what it is sent, and lets a test wait for a page or a message. */
function fakePanel() {
  const waiting = new Set()
  const listeners = {}
  const seen = (item) => waiting.forEach((check) => check(item))
  let html = ''
  const until = (matches) =>
    new Promise((resolve) => {
      const check = (item) => {
        if (!matches(item)) return
        waiting.delete(check)
        resolve(item)
      }
      waiting.add(check)
    })
  return {
    active: false,
    until,
    receive: (message) => listeners.message(message),
    reveal() {},
    dispose: () => listeners.dispose(),
    onDidDispose: (cb) => ((listeners.dispose = cb), { dispose() {} }),
    webview: {
      cspSource: 'https://local.invalid',
      asWebviewUri: (s) => s,
      onDidReceiveMessage: (cb) => ((listeners.message = cb), { dispose() {} }),
      async postMessage(message) {
        seen(message)
        return true
      },
      get html() {
        return html
      },
      set html(value) {
        html = value
        seen(value)
      },
    },
  }
}

/** Starts the extension with one Markdown document open, and returns what a person can do and see. */
function launch(t, { markdown, cursor = 0, columnWidth = 1088, colors }) {
  const open = (text) => ({
    text,
    uri: 'file:///shop.md',
    fileName: 'shop.md',
    version: 1,
    isClosed: false,
    languageId: 'markdown',
    getText() {
      return this.text
    },
    offsetAt: (position) => position,
    positionAt: (offset) => offset,
  })
  let document = open(markdown)
  const editor = {
    commands: new Map(),
    panels: {},
    dialogs: [],
    warnings: [],
    outputs: [],
    problems: [],
    whileSaving() {},
    document,
    /** Replaces the text as typing would. */
    edit(next) {
      document.text = next
      document.version++
      listeners.change.forEach((cb) => cb({ document, contentChanges: [{}] }))
    },
    /** Closes the file and opens it again with what is on disk by then, which gives it a new document. */
    reopen(saved) {
      document.isClosed = true
      document = open(saved)
      listeners.open.forEach((cb) => cb(document))
    },
    setColors(next) {
      colors = next
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.colors' }))
    },
    setColumnWidth(width) {
      columnWidth = width
      listeners.settings.forEach((cb) => cb({ affectsConfiguration: (name) => name === 'relay.columnWidth' }))
    },
  }
  const listeners = { change: [], open: [], settings: [] }
  const noop = () => ({ dispose() {} })
  const listen = (list) => (cb) => (list.push(cb), { dispose() {} })
  globalThis.relayEditorTest = {
    ColorThemeKind: { Light: 1, HighContrastLight: 4 },
    ViewColumn: { Beside: -2 },
    Uri: { joinPath: join },
    Range: function (start, end) {
      return { start, end }
    },
    CodeActionKind: { QuickFix: 'quickfix' },
    CodeAction: class {
      constructor(title, kind) {
        Object.assign(this, { title, kind })
      }
    },
    DiagnosticSeverity: { Error: 0, Warning: 1 },
    Diagnostic: class {
      constructor(range, message, severity) {
        Object.assign(this, { range, message, severity })
      }
    },
    WorkspaceEdit: class {
      edits = []
      replace(uri, range, replacement) {
        this.edits.push([uri, range.start, range.end, replacement])
      }
    },
    window: {
      activeTextEditor: {
        document,
        selection: { active: cursor },
        async edit(change) {
          change({
            replace({ start, end }, value) {
              editor.edit(document.text.slice(0, start) + value + document.text.slice(end))
            },
          })
          return true
        },
      },
      activeColorTheme: { kind: 1 },
      createWebviewPanel: (type) => (editor.panels[type] = fakePanel()),
      onDidChangeActiveColorTheme: noop,
      onDidChangeActiveTextEditor: noop,
      showInformationMessage: async (message) => {
        editor.dialogs.push(message)
        return 'Choose destination'
      },
      showSaveDialog: async () => {
        editor.whileSaving()
        return { scheme: 'file', path: 'chosen.svg' }
      },
      showWarningMessage: async (message) => editor.warnings.push(message),
      showErrorMessage: async (message) => assert.fail(message),
    },
    workspace: {
      getConfiguration: () => ({ get: (key) => ({ columnWidth, colors })[key] }),
      onDidChangeConfiguration: listen(listeners.settings),
      onDidChangeTextDocument: listen(listeners.change),
      onDidOpenTextDocument: listen(listeners.open),
      onDidCloseTextDocument: noop,
      fs: { writeFile: async (uri, data) => editor.outputs.push([uri.path, data.toString()]) },
    },
    languages: {
      createDiagnosticCollection: () => ({
        ...noop(),
        set: (_, problems) => (editor.problems = problems),
        clear: () => (editor.problems = []),
      }),
      registerCodeActionsProvider: (_, provider) => ((editor.fixes = provider), noop()),
      registerRenameProvider: (_, provider) => ((editor.rename = provider), noop()),
    },
    commands: {
      registerCommand: (name, cb) => (editor.commands.set(name, cb), noop()),
    },
  }
  const context = { extensionPath, extensionUri: 'extension', subscriptions: [] }
  editor.context = context
  t.after(() => {
    for (const item of context.subscriptions.reverse()) item.dispose()
  })
  // A fresh copy of the bundle reads this test's stand-in.
  const require = createRequire(import.meta.url)
  for (const path of [join(dir, 'node_modules/vscode/index.js'), join(extensionPath, manifest.main)])
    delete require.cache[realpathSync(path)]
  require(join(extensionPath, manifest.main)).activate(context)
  return editor
}

test(
  'packaged commands export the selected view and the cursor poster, and reject edits during Save',
  { timeout: 20000 },
  async (t) => {
    assert.equal(manifest.contributes['markdown.markdownItPlugins'], undefined)
    const editor = launch(t, { markdown: shop, cursor: shop.indexOf('orders[Orders]') })
    await editor.commands.get('relay.openSidePreview')()
    const panel = editor.panels['relay.preview']
    const drawn = panel.until((message) => message.op === 'render')
    await panel.receive({ op: 'ready' })
    const rendered = await drawn
    assert.match(rendered.html, /Retry worker/)
    assert.match(panel.webview.html, /default-src 'none'/)
    const exportCommand = editor.commands.get('relay.exportSvg')
    await panel.receive({ ...retry, op: 'select', ticket: rendered.ticket })
    panel.active = true
    await exportCommand()
    panel.active = false
    await exportCommand()
    editor.whileSaving = () => editor.edit(shop)
    await exportCommand()
    await panel.receive({ ...retry, ticket: rendered.ticket })
    assert.deepEqual(editor.outputs, [
      ['chosen.svg', renderSvg(article.roots[0].views[2].scene, { theme: 'light', step: 'attempt' }).value],
      ['chosen.svg', renderSvg(article.roots[0].views[0].scene, { theme: 'light' }).value],
    ])
    assert.deepEqual(editor.dialogs, [
      'Export shop.payments.retry · attempt · light · wide?',
      'Export shop · poster · light · wide?',
      'Export shop · poster · light · wide?',
    ])
    assert.deepEqual(editor.warnings, ['The diagram changed. Select the current diagram and export again.'])
  },
)

test('the editor redraws with team colors and falls back once for a bad setting', { timeout: 20000 }, async (t) => {
  const colors = { light: { paper: '#fffaf2' }, dark: { paper: '#1b1524' } }
  const editor = launch(t, {
    markdown: shop,
    colors: new Proxy(colors, {}),
    cursor: shop.indexOf('orders[Orders]'),
  })
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const rendered = () => panel.until((message) => message.op === 'render')
  const first = rendered()
  await panel.receive({ op: 'ready' })
  assert.match((await first).html, /fill="#fffaf2"/)
  await editor.commands.get('relay.exportSvg')()
  assert.match(editor.outputs[0][1], /fill="#fffaf2"/)
  const next = rendered()
  editor.setColors('red')
  const fallback = await next
  assert.match(fallback.html, /fill="#ffffff"/)
  assert.doesNotMatch(fallback.html, /#fffaf2/)
  assert.equal(fallback.findings.length, 1)
  assert.match(fallback.findings[0].message, /relay\.colors/)
})

test('a warning about the colors names the setting and leaves the document clean', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: '# Title\n\n' + shop, colors: { light: { store: '#ffd6a5' } } })
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const drawn = panel.until((message) => message.op === 'render')
  await panel.receive({ op: 'ready' })
  assert.deepEqual((await drawn).findings.map(({ code, message }) => [code, /relay\.colors/.test(message)]), [['W_COLORS', true]])
  assert.deepEqual(editor.problems, [])
})

test('the export dialog spells a quoted path and the panel keeps its stored ID', { timeout: 20000 }, async (t) => {
  const markdown = [
    '```mermaid', 'flowchart LR', 'web --> api.v2[New API]', '%%@relay 1', '%%@view shop "Shop"', '```',
    '', '```mermaid', 'flowchart LR', 'web --> rules[Rules]', '%%@relay 1', '%%@view shop."api.v2"', '```',
  ].join('\n')
  const editor = launch(t, { markdown })
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const drawn = panel.until((message) => message.op === 'render')
  await panel.receive({ op: 'ready' })
  const { ticket, roots } = await drawn
  const path = roots[0][1].path
  assert.equal(path, 'shop.api%2Ev2')
  await panel.receive({ op: 'export', ticket, root: 0, path })
  assert.deepEqual(editor.dialogs, ['Export shop."api.v2" · poster · light · wide?'])
})

test('Show All Views uses the editor palette around each drawing', { timeout: 20000 }, async (t) => {
  const colors = { light: { paper: '#fffaf2' }, dark: { paper: '#1b1524' } }
  const editor = launch(t, { markdown: shop, colors })
  await editor.commands.get('relay.showAllViews')()
  const page = await editor.panels['relay.allViews'].until((html) => html.includes('<h1>4 diagrams'))
  assert.equal(page.includes('background:#fffaf2'), true)
  assert.equal(page.includes('%23fffaf2'), true)
})

test(
  'Show All Views draws every view, then follows edits and the column width',
  { timeout: 20000 },
  async (t) => {
    const editor = launch(t, { markdown: shop })
    await editor.commands.get('relay.showAllViews')()
    const panel = editor.panels['relay.allViews']
    const shows = (pattern) => panel.until((page) => pattern.test(page))

    const page = await shows(/<h1>4 diagrams, /)
    assert.match(page, /checked for a 1088 px column/)
    assert.match(page, /default-src 'none'; img-src data:/)
    const titles = [...page.matchAll(/<h[23]>(.*?)<\/h/g)].map(([, title]) => title)
    assert.deepEqual(
      titles,
      article.roots[0].views.map((view) => view.scene.title),
    )

    const narrow = shows(/checked for a 640 px column/)
    editor.setColumnWidth(640)
    await narrow

    const empty = shows(/There are no diagrams to show/)
    editor.edit('Only prose.')
    await empty
  },
)

test(
  'Show All Views says what is wrong, whether other diagrams are drawn or none is',
  { timeout: 20000 },
  async (t) => {
    const good = '```mermaid\nflowchart LR\n  app --> db\n  %%@relay 1\n```\n'
    const broken = good.replace('%%@relay 1', '%%@relay 1\n  %%@kind ghost store')
    const editor = launch(t, { markdown: good + '\n' + broken })
    await editor.commands.get('relay.showAllViews')()
    const panel = editor.panels['relay.allViews']
    const shows = (pattern) => panel.until((page) => pattern.test(page))

    assert.match(await shows(/<h1>1 diagram, /), /<li>Line 11: [^<]*ghost/)

    const alone = shows(/<li>Line 5: [^<]*ghost/)
    editor.edit(broken)
    assert.doesNotMatch(await alone, /There are no diagrams/)
  },
)

test('Show All Views follows its file through a close and reopen', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: shop })
  await editor.commands.get('relay.showAllViews')()
  const panel = editor.panels['relay.allViews']
  const shows = (pattern) => panel.until((page) => pattern.test(page))
  await shows(/<h1>4 diagrams, /)

  const reopened = shows(/<h1>1 diagram, /)
  editor.reopen('```mermaid\nflowchart LR\n  app --> db\n  %%@relay 1\n```\n')
  await reopened

  const edited = shows(/There are no diagrams to show/)
  editor.edit('Only prose.')
  await edited
})

test(
  'the column width decides which drawings Problems warns about, and a width out of range uses the nearest limit',
  { timeout: 20000 },
  async (t) => {
    const chain =
      '```mermaid\nflowchart LR\n  app --> api --> queue --> worker --> store\n  %%@relay 1\n```\n'
    const editor = launch(t, { markdown: chain, columnWidth: 4000 })
    await editor.commands.get('relay.openSidePreview')()
    const panel = editor.panels['relay.preview']
    const drawn = () => panel.until((message) => message.op === 'render')
    const wide = drawn()
    await panel.receive({ op: 'ready' })
    await wide
    assert.deepEqual(editor.problems, [])

    const narrow = drawn()
    editor.setColumnWidth(100)
    await narrow
    assert.deepEqual(
      editor.problems.map(({ code, severity }) => [code, severity]),
      [['W_FOLD', 1]],
    )
    assert.match(editor.problems[0].message, /480/)
  },
)

const system = readFileSync('docs/large-systems.md', 'utf8')
const positionOf = (text) => system.indexOf(text)

test(
  'Rename Symbol edits every mention in the unsaved text, or says why it will not',
  { timeout: 20000 },
  async (t) => {
    const editor = launch(t, { markdown: system })
    const { document, rename } = editor
    const inner = positionOf('refunds --> stripe') + 'refunds --> '.length

    assert.deepEqual(await rename.prepareRename(document, inner + 2), {
      range: { start: inner, end: inner + 'stripe'.length },
      placeholder: 'stripe',
    })
    const { edits } = await rename.provideRenameEdits(document, inner, 'payments')
    const expected = value(
      renamePart(value(compileDocument(system)), { root: 0, view: 'shop', id: 'stripe' }, 'payments'),
    ).edits
    assert.ok(expected.length > 4)
    assert.deepEqual(
      edits,
      expected.map(({ range, text }) => [document.uri, range.start, range.end, text]),
    )

    await assert.rejects(rename.provideRenameEdits(document, inner, 'mailer'), /already means another part/)
    await assert.rejects(
      rename.prepareRename(document, positionOf('Background work]')),
      /Put the cursor on the ID/,
    )
    assert.equal(await rename.prepareRename(document, positionOf('One drawing can hold')), undefined)
  },
)

const fenced = (lines) => ['```mermaid', ...lines, '```', ''].join('\n')

for (const [name, body, id, next, expected] of [
  [
    'a state',
    [
      'stateDiagram-v2', '  [*] --> placed', '  placed --> paid', '  note right of placed : New',
      '  %%@relay 1', '  %%@step pay "Paid"', '  %%@send placed -> paid',
    ],
    'placed',
    'ordered',
    [
      'stateDiagram-v2', '  [*] --> ordered', '  ordered --> paid', '  note right of ordered : New',
      '  %%@relay 1', '  %%@step pay "Paid"', '  %%@send ordered -> paid',
    ],
  ],
  [
    'a table',
    [
      'erDiagram', '  buyer ||--o{ parcel : "gets a parcel"', '  parcel {', '    int parcel PK',
      '  }', '  %%@relay 1',
    ],
    'parcel',
    'box',
    [
      'erDiagram', '  buyer ||--o{ box : "gets a parcel"', '  box {', '    int parcel PK', '  }',
      '  %%@relay 1',
    ],
  ],
  [
    'a class',
    [
      'classDiagram', '  class Order {', '    +copy() Order', '  }', '  Order --> Receipt',
      '  Order : -int id', '  note for Order "Kept"', '  %%@relay 1',
    ],
    'Order',
    'Purchase',
    [
      'classDiagram', '  class Purchase {', '    +copy() Order', '  }', '  Purchase --> Receipt',
      '  Purchase : -int id', '  note for Purchase "Kept"', '  %%@relay 1',
    ],
  ],
  [
    'a task',
    [
      'gantt', '  Pack :move, 2027-01-04, 5d', '  Check the move :check, after move, 2d',
      '  %%@relay 1', '  %%@view plan "Plan"', '  %%@changes move shop.payments',
      '```', '', '```mermaid',
      'flowchart LR', '  move[Movers] --> payments[Payments]', '  %%@relay 1', '  %%@view shop "Shop"',
    ],
    'move',
    'pack',
    [
      'gantt', '  Pack :pack, 2027-01-04, 5d', '  Check the move :check, after pack, 2d',
      '  %%@relay 1', '  %%@view plan "Plan"', '  %%@changes pack shop.payments',
      '```', '', '```mermaid',
      'flowchart LR', '  move[Movers] --> payments[Payments]', '  %%@relay 1', '  %%@view shop "Shop"',
    ],
  ],
  [
    'a part that a plan changes',
    [
      'flowchart LR', '  orders --> payments[Payments]', '  %%@relay 1', '  %%@view shop "Shop"',
      '```', '', '```mermaid',
      'gantt', '  section payments', '  New payments :payments, 2027-01-04, 5d',
      '  %%@relay 1', '  %%@view plan "Plan"', '  %%@changes payments shop.payments',
    ],
    'payments',
    'billing',
    [
      'flowchart LR', '  orders --> billing[Payments]', '  %%@relay 1', '  %%@view shop "Shop"',
      '```', '', '```mermaid',
      'gantt', '  section payments', '  New payments :payments, 2027-01-04, 5d',
      '  %%@relay 1', '  %%@view plan "Plan"', '  %%@changes payments shop.billing',
    ],
  ],
])
  test('Rename Symbol changes ' + name + ' where the diagram means it', { timeout: 20000 }, async (t) => {
    const markdown = fenced(body)
    const { document, rename } = launch(t, { markdown })
    const { edits } = await rename.provideRenameEdits(document, markdown.indexOf(id) + 1, next)
    const renamed = edits
      .toSorted((a, b) => b[1] - a[1])
      .reduce((text, [, start, end, to]) => text.slice(0, start) + to + text.slice(end), markdown)
    assert.equal(renamed, fenced(expected))
  })

test('Rename Symbol refuses a choice and says only states have a name', { timeout: 20000 }, async (t) => {
  const markdown = fenced([
    'stateDiagram-v2', '  state check <<choice>>', '  placed --> check',
    '  check --> paid : approved', '  check --> refused : declined', '  %%@relay 1',
  ])
  const { document, rename } = launch(t, { markdown })
  const at = markdown.indexOf('check --> paid') + 1
  await assert.rejects(rename.provideRenameEdits(document, at, 'decide'), /Only a state can be renamed/)
})

const taskWanted = 'Put the cursor on the ID of a task, such as move in Move :move, 5d.'
const partWanted = 'Put the cursor on the ID of a part, such as orders in orders[Orders].'
/** The second fence has a flowchart and a plan, so the fence alone doesn't say which sentence is right. */
const planned = fenced([
  'gantt', '  excludes weekends', '  section Payments', '  Pack :pack, 2027-01-04, 5d',
  '  Cut over :2027-01-18, 1d', '  %%@relay 1',
]) + '\n' + fenced([
  'flowchart LR', '  orders[Orders desk] --> works', '  mermaid works["Works"] {', '    gantt',
  '    section Kitchen', '    Paint :paint, 2027-02-01, 2d', '  }', '  %%@relay 1', '  %%@view shop "Shop"',
])
for (const [place, words, asked, renaming] of [
  ['a section', 'Payments', taskWanted, taskWanted],
  ['the days off', 'weekends', taskWanted, taskWanted],
  ['a date', '2027-01-04', taskWanted, taskWanted],
  ['a task without an ID', 'Cut over', taskWanted, taskWanted],
  ['a section of a plan inside a part', 'Kitchen', taskWanted, taskWanted],
  ['a name in the flowchart around a plan', 'Orders desk', partWanted, 'Put the cursor on the ID of a part.'],
])
  test('Rename Symbol on ' + place + ' says what to put the cursor on', { timeout: 20000 }, async (t) => {
    const { document, rename } = launch(t, { markdown: planned })
    const at = planned.indexOf(words) + 1
    await assert.rejects(rename.prepareRename(document, at), { message: asked })
    await assert.rejects(rename.provideRenameEdits(document, at, 'next'), { message: renaming })
  })

for (const [name, body, code, token] of [
  [
    'a state diagram',
    [
      'stateDiagram-v2', '  placed --> paid', '  %%@relay 1', '  %%@step pay "Paid"',
      '  %%@send placed -> payd',
    ],
    'E_REFERENCE',
    'payd',
  ],
  [
    'an ER diagram',
    ['erDiagram', '  buyer ||--o{ parcel : gets', '  %%@relay 1', '  %%@step pay "Paid"'],
    'E_UNSUPPORTED',
    'step',
  ],
  [
    'a class diagram',
    ['classDiagram', '  Order --> Receipt', '  note for Ordr "Kept"'],
    'E_REFERENCE',
    'Ordr',
  ],
  [
    'a plan',
    ['gantt', '  dateFormat DD-MM-YYYY', '  Pack :pack, 04-01-2027, 5d', '  Cut over :cut, 2027-03-20, 1d', '  %%@relay 1'],
    'E_SYNTAX',
    '2027-03-20',
  ],
])
  test('Problems marks a mistake in ' + name + ' at its own token', { timeout: 20000 }, async (t) => {
    const markdown = '# Orders\n\n' + fenced(body)
    const editor = launch(t, { markdown })
    await editor.commands.get('relay.openSidePreview')()
    const panel = editor.panels['relay.preview']
    const drawn = panel.until((message) => message.op === 'render')
    await panel.receive({ op: 'ready' })
    await drawn
    assert.deepEqual(
      editor.problems.map((p) => [p.code, p.severity, markdown.slice(p.range.start, p.range.end)]),
      [[code, 0, token]],
    )
  })

test('a rename is dropped when the text changes while it runs', { timeout: 20000 }, async (t) => {
  const editor = launch(t, { markdown: system })
  const renaming = editor.rename.provideRenameEdits(editor.document, positionOf('stripe[Stripe]'), 'payments')
  editor.edit('A new first line.\n' + system)
  await assert.rejects(renaming, /The document changed/)
})

const typo = [
  '~~~mermaid',
  'flowchart LR',
  'a --> b',
  '%%@relay 1',
  '%%@step start "Start"',
  '%%@send a -> missing "Go"',
  '~~~',
].join('\n')

async function quickFixes(t, markdown = typo) {
  const editor = launch(t, { markdown })
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const drawn = panel.until((message) => message.op === 'render')
  await panel.receive({ op: 'ready' })
  const { ticket } = await drawn
  const range = { intersection: (span) => span }
  const actions = (token) => editor.fixes.provideCodeActions(editor.document, range, {}, token)
  const apply = editor.commands.get('relay.applyRepair')
  return { editor, ticket, actions, apply }
}

test('Quick Fix offers and applies the only replacement that repairs the document', async (t) => {
  const { editor, ticket, actions, apply } = await quickFixes(t)
  const fixes = await actions()
  assert.deepEqual(fixes.map((fix) => [fix.title, fix.kind]), [['Replace missing with b', 'quickfix']])
  const { command } = fixes[0]
  assert.equal(command.command, 'relay.applyRepair')
  assert.deepEqual(command.arguments, [ticket, 0, 'b'])
  await apply(ticket, 0, 'a')
  assert.equal(editor.document.text, typo)
  await apply(...command.arguments)
  assert.equal(editor.document.text, typo.replace('missing', 'b'))
})

test('Quick Fix refuses two valid replacements even if a command names one', async (t) => {
  const ambiguous = typo.replace('a --> b', 'a --> b\na --> c')
  const { editor, ticket, actions, apply } = await quickFixes(t, ambiguous)
  assert.deepEqual(await actions(), [])
  await apply(ticket, 0, 'b')
  assert.equal(editor.document.text, ambiguous)
})

test('Quick Fix drops suggestions when the document changes during validation', async (t) => {
  const { editor, actions } = await quickFixes(t)
  const pending = actions()
  editor.edit('Another line.\n' + typo)
  assert.deepEqual(await pending, [])
})

test('Quick Fix checks the document again before making the edit', async (t) => {
  const { editor, ticket, apply } = await quickFixes(t)
  const pending = apply(ticket, 0, 'b')
  editor.edit(typo + '\nNew text.')
  await pending
  assert.equal(editor.document.version, 2)
  assert.equal(editor.document.text, typo + '\nNew text.')
})

test('a cancelled Quick Fix returns no suggestions and a later request still works', async (t) => {
  const { actions } = await quickFixes(t)
  const token = {
    isCancellationRequested: false,
    onCancellationRequested(listener) {
      this.cancel = listener
      return { dispose() {} }
    },
  }
  const pending = actions(token)
  token.isCancellationRequested = true
  token.cancel?.()
  assert.deepEqual(await pending, [])
  assert.deepEqual((await actions()).map((fix) => fix.title), ['Replace missing with b'])
})

test('two places that ask for a Quick Fix at once both get it', async (t) => {
  const { actions } = await quickFixes(t)
  const live = () => ({ isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) })
  const answers = await Promise.all([actions(live()), actions(live())])
  assert.deepEqual(
    answers.map((fixes) => fixes.map((fix) => fix.title)),
    [['Replace missing with b'], ['Replace missing with b']],
  )
})

test('a repair worker exit reports the failure and the next Quick Fix can retry', async (t) => {
  const { editor, actions } = await quickFixes(t)
  const errors = []
  const logged = t.mock.method(console, 'error', () => {})
  globalThis.relayEditorTest.window.showErrorMessage = (message) => errors.push(message)
  editor.context.extensionPath = mkdtempSync(join(dir, 'exit-'))
  const worker = join(editor.context.extensionPath, 'worker.cjs')
  writeFileSync(worker, "require('node:worker_threads').parentPort.close()")
  assert.deepEqual(await actions(), [])
  assert.deepEqual(errors, ['Relay could not complete the operation. Check the Extension Host log and try again.'])
  assert.match(logged.mock.calls[0].arguments[1].message, /Relay compiler exited with code 0/)
  editor.context.extensionPath = extensionPath
  assert.deepEqual((await actions()).map((fix) => fix.title), ['Replace missing with b'])
})
