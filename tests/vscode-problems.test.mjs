/** Exercises Problems and repairs through the installed extension without relying on panel timing. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, dir, extensionPath } from './vscode-editor.mjs'

const marked = [
  '~~~mermaid', 'flowchart LR', 'a --> b', '%%@relay 1', '%%@step start "Start"', '%%@send a -> missing', '~~~',
].join('\n')
const fixed = marked.replace('missing', 'b')
const ordinary = '```mermaid\nclassDiagram\nOrder --> Receipt\nnote for Ordr "Kept"\n```'
const summary = (items) => items.map(({ code, severity }) => [code, severity])
const deadline = { timeout: 20000 }

test('Problems checks the active file first and closing one file leaves the other warning', deadline, async (t) => {
  const editor = launch(t, { markdown: marked, others: [[ordinary, 'draft', 'untitled']] })
  const [draft] = globalThis.relayEditorTest.workspace.textDocuments
  await editor.checked(draft)
  assert.deepEqual(editor.history.map(([uri, items]) => [uri, summary(items)]), [
    ['file:///shop.md', [['E_REFERENCE', 0]]],
    ['untitled:///draft', [['E_REFERENCE', 1]]],
  ])
  editor.close(editor.document)
  assert.deepEqual([...editor.diagnostics.keys()], ['untitled:///draft'])
})

test('opening, moving and closing the preview leaves both files in Problems exactly once', deadline, async (t) => {
  const editor = launch(t, { markdown: marked })
  const other = editor.open(ordinary, 'other.md')
  await editor.checked(other)
  const before = new Map(editor.diagnostics)
  assert.equal(before.size, 2)
  await editor.commands.get('relay.openSidePreview')()
  const panel = editor.panels['relay.preview']
  const rendered = () => panel.until((message) => message.op === 'render')
  const first = rendered()
  await panel.receive({ op: 'ready' })
  assert.deepEqual(summary((await first).findings), [['E_REFERENCE', 'error']])
  assert.deepEqual(editor.diagnostics, before)
  const next = rendered()
  editor.focus(other)
  assert.deepEqual(summary((await next).findings), [['E_REFERENCE', 'warning']])
  panel.dispose()
  assert.deepEqual(editor.diagnostics, before)
  assert.equal(editor.history.length, 2)
})

test('empty files, prose, Git diffs and oversized UTF-8 files send no checks', deadline, async (t) => {
  const editor = launch(t, { markdown: '' })
  editor.open('Mention `mermaid` or ```mermaid here.\n~~~js\nmermaid\n~~~', 'notes.md')
  editor.open(marked, 'old.md', 'git')
  editor.open(marked + '\n' + 'é'.repeat(1024 * 1024), 'large.md')
  const valid = editor.open('> ' + marked.replaceAll('\n', '\n> '), 'quoted.md')
  assert.deepEqual(summary(await editor.checked(valid)), [['E_REFERENCE', 0]])
  assert.deepEqual(editor.requests.map(({ ticket }) => ticket.uri), ['file:///quoted.md'])
})

test('changing language closes Markdown diagnostics and switching back checks the file again', deadline, async (t) => {
  const editor = launch(t, { markdown: marked })
  await editor.checked()
  editor.close(editor.document)
  const plain = editor.open(marked, 'shop.md', 'file', 'plaintext')
  assert.equal(editor.diagnostics.size, 0)
  editor.close(plain)
  const reopened = editor.open(ordinary)
  assert.deepEqual(summary(await editor.checked(reopened)), [['E_REFERENCE', 1]])
  assert.deepEqual(editor.requests.map(({ text }) => text), [marked, ordinary])
})

test('closing during a check discards its answer even when the URI reopens', deadline, async (t) => {
  const editor = launch(t, { markdown: marked })
  editor.reopen(fixed)
  assert.deepEqual(await editor.checked(), [])
  assert.deepEqual(editor.history, [['file:///shop.md', []]])
})

test('older answers never appear and rapid edits check only the last text after 300 ms', deadline, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const editor = launch(t, { markdown: marked })
  editor.edit(ordinary)
  t.mock.timers.tick(299)
  editor.edit(fixed)
  const other = editor.open(ordinary, 'other.md')
  await editor.checked(other)
  t.mock.timers.tick(299)
  assert.deepEqual(editor.requests.map(({ text }) => text), [marked, ordinary])
  assert.deepEqual([...editor.diagnostics.keys()], ['file:///other.md'])
  t.mock.timers.tick(1)
  assert.deepEqual(await editor.checked(), [])
  assert.deepEqual(editor.requests.map(({ text }) => text), [marked, ordinary, fixed])
})

test('an edit replaces a waiting check and the newly active file goes next', deadline, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const editor = launch(t, { markdown: marked })
  const waiting = editor.open(marked, 'waiting.md')
  editor.edit(fixed, waiting)
  t.mock.timers.tick(300)
  const active = editor.open(ordinary, 'active.md')
  editor.focus(active)
  assert.equal(editor.requests.length, 1)
  assert.deepEqual(await editor.checked(waiting), [])
  assert.deepEqual(editor.requests.map(({ text }) => text), [marked, ordinary, fixed])
})

test('problems stay listed while someone types and go when the last diagram does', deadline, async (t) => {
  const editor = launch(t, { markdown: marked })
  await editor.checked()
  editor.edit(marked + '\n')
  assert.deepEqual(summary(editor.diagnostics.get('file:///shop.md')), [['E_REFERENCE', 0]])
  await editor.checked()
  t.mock.timers.enable({ apis: ['setTimeout'] })
  editor.edit('# Shop')
  t.mock.timers.tick(300)
  assert.equal(editor.diagnostics.size, 0)
})

test('Quick Fix repairs an error without a preview and clears Problems', deadline, async (t) => {
  const editor = launch(t, { markdown: marked })
  assert.deepEqual(summary(await editor.checked()), [['E_REFERENCE', 0]])
  const actions = await editor.fixes.provideCodeActions(editor.document, { intersection: (span) => span })
  assert.deepEqual(actions.map(({ title }) => title), ['Replace missing with b'])
  const { command } = actions[0]
  await editor.commands.get(command.command)(...command.arguments)
  assert.equal(editor.document.text, fixed)
  assert.deepEqual(await editor.checked(), [])
})

test('a stopped compiler reports once and the next edit checks again', deadline, async (t) => {
  const editor = launch(t, { markdown: '' })
  const logged = t.mock.method(console, 'error', () => {})
  const reported = Promise.withResolvers()
  const errors = []
  globalThis.relayEditorTest.window.showErrorMessage = (message) => {
    errors.push(message)
    reported.resolve()
  }
  editor.context.extensionPath = mkdtempSync(join(dir, 'exit-'))
  writeFileSync(join(editor.context.extensionPath, 'worker.cjs'), "require('node:worker_threads').parentPort.close()")
  editor.edit(marked)
  await reported.promise
  editor.context.extensionPath = extensionPath
  editor.edit(ordinary)
  assert.deepEqual(summary(await editor.checked()), [['E_REFERENCE', 1]])
  assert.equal(errors.length, 1)
  assert.match(logged.mock.calls[0].arguments[1].message, /Relay compiler exited with code 0/)
})
