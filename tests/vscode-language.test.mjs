/** Exercises the Markdown providers with a real compiler worker and a small stand-in for VS Code. */
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSync } from 'esbuild'

let extensionPath, languageFeatures
const editor = {
  languages: {
    registerCompletionItemProvider(language, provider, ...triggers) {
      editor.completion = { language, provider, triggers }
      return { dispose() { delete editor.completion } }
    },
    registerHoverProvider(language, provider) {
      editor.hover = { language, provider }
      return { dispose() { delete editor.hover } }
    },
  },
  CompletionItemKind: { Keyword: 1, Variable: 2 },
  CompletionItem: class {
    constructor(label, kind) { Object.assign(this, { label, kind }) }
  },
  Range: class {
    constructor(start, end) { Object.assign(this, { start, end }) }
  },
  Hover: class {
    constructor(contents, range) { Object.assign(this, { contents, range }) }
  },
}

before(() => {
  extensionPath = mkdtempSync(join(tmpdir(), 'relay-language-'))
  const vscode = join(extensionPath, 'node_modules/vscode')
  mkdirSync(vscode, { recursive: true })
  globalThis.relayLanguageEditor = editor
  writeFileSync(join(vscode, 'index.js'), 'module.exports=globalThis.relayLanguageEditor')
  buildSync({
    entryPoints: ['apps/vscode/src/language.mjs', 'apps/vscode/src/worker.mjs'],
    alias: Object.fromEntries(['author', 'markdown', 'publish', 'reader', 'validate', 'source'].map((entry) => {
      const name = '@steamfield/relay/' + entry
      return [name, createRequire(import.meta.url).resolve(name)]
    })),
    bundle: true, platform: 'node', external: ['vscode'], outdir: extensionPath,
    outExtension: { '.js': '.cjs' },
  })
  languageFeatures = createRequire(import.meta.url)(join(extensionPath, 'language.cjs')).languageFeatures
})

after(() => {
  delete globalThis.relayLanguageEditor
  if (extensionPath) rmSync(extensionPath, { recursive: true, force: true })
})

function document(text) {
  const lines = text.split('\n')
  return {
    uri: 'file:///draft.md', version: 1,
    getText: () => text,
    lineAt: (line) => ({ text: lines[line] }),
    offsetAt: ({ line, character }) => lines.slice(0, line).join('\n').length + Number(line > 0) + character,
    positionAt(offset) {
      const before = text.slice(0, offset).split('\n')
      return { line: before.length - 1, character: before.at(-1).length }
    },
  }
}

function providers(t, context) {
  const errors = []
  const registration = languageFeatures(context, (error) => errors.push(error))
  t.after(() => {
    registration.dispose()
    assert.equal(editor.completion, undefined)
    assert.equal(editor.hover, undefined)
    assert.deepEqual(errors, [])
  })
  return [editor.completion.provider.provideCompletionItems, editor.hover.provider.provideHover]
}

test('Markdown completion and hover return the worker’s edits and command help', async (t) => {
  const [complete, hover] = providers(t, { extensionPath })
  assert.equal(editor.completion.language, 'markdown')
  assert.equal(editor.hover.language, 'markdown')
  assert.deepEqual(editor.completion.triggers, ['%', '@', ' ', '"', '.'])
  const doc = document('```mermaid\nflowchart LR\napi.v2[Orders]\n%%@relay 1\n%%@state ap\n```')
  const end = { line: 4, character: 11 }
  const [item] = await complete(doc, end)
  assert.deepEqual({ ...item }, {
    label: 'api.v2', kind: 2, detail: 'Orders', insertText: '"api.v2"',
    range: new editor.Range({ line: 4, character: 9 }, end),
  })
  const help = await hover(doc, { line: 4, character: 4 })
  assert.match(help.contents[0], /%%@state <part> <state>/)
  assert.match(help.contents[1], /status/)
  assert.deepEqual(help.range, new editor.Range({ line: 4, character: 0 }, { line: 4, character: 8 }))
  assert.equal(await hover(doc, end), undefined)
})

test('neither provider starts a worker outside a Mermaid fence', async (t) => {
  const [complete, hover] = providers(t, { get extensionPath() { throw new Error('Started a worker') } })
  const doc = document('%%@state\n```text\n%%@state\n```')
  for (const line of [0, 2]) {
    assert.equal(await complete(doc, { line, character: 4 }), undefined)
    assert.equal(await hover(doc, { line, character: 4 }), undefined)
  }
})

test('a hover and a completion at the same time both answer', async (t) => {
  const [complete, hover] = providers(t, { extensionPath })
  const doc = document('```mermaid\nflowchart LR\na --> b\n%%@relay 1\n%%@state \n```')
  const [items, help] = await Promise.all([
    complete(doc, { line: 4, character: 9 }), hover(doc, { line: 4, character: 4 }),
  ])
  assert.deepEqual(items.map(({ label }) => label), ['a', 'b'])
  assert.match(help.contents[0], /%%@state/)
})

test('an answer about older text is dropped', async (t) => {
  const [complete] = providers(t, { extensionPath })
  const doc = document('```mermaid\nflowchart LR\na --> b\n%%@relay 1\n%%@state \n```')
  const pending = complete(doc, { line: 4, character: 9 })
  doc.version++
  assert.equal(await pending, undefined)
})
