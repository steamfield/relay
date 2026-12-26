/** Exercises file selection and disk edits through the packaged preview commands. */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { launch, manifest } from './vscode-editor.mjs'

const shop = readFileSync('Examples/shop.md', 'utf8')
const diagram = (label) => ['~~~mermaid', 'flowchart LR', 'a --> b[' + label + ']', '%%@relay 1', '~~~'].join('\n')
const deadline = { timeout: 20000 }
const side = 'relay.openSidePreview'
const rendered = (panel) => panel.until((message) => message.op === 'render')
const reveal = (ticket) => ({ op: 'reveal', ticket, root: 0, path: 'diagram' })

async function ready(editor) {
  const panel = editor.panels['relay.preview']
  const drawing = rendered(panel)
  await panel.receive({ op: 'ready' })
  return { panel, first: await drawing }
}

async function preview(editor) {
  await editor.commands.get(side)()
  return ready(editor)
}

test('code and empty focus preserve the selected view and step until Markdown takes focus', deadline, async (t) => {
  const editor = launch(t, { markdown: shop })
  const { panel, first } = await preview(editor)
  await panel.receive({ op: 'select', ticket: first.ticket, root: 0, path: 'shop.payments.retry', step: 'attempt' })
  editor.focus(editor.open('', 'app.ts', 'file', 'typescript'))
  editor.focus()
  panel.active = true
  await editor.commands.get('relay.exportSvg')()
  assert.deepEqual(editor.dialogs, ['Export shop.payments.retry · attempt · light · wide?'])
  assert.deepEqual(panel.messages.map((m) => m.op), ['render'])
  const drawing = rendered(panel)
  editor.focus(editor.open(diagram('Switched'), 'next.md'))
  assert.match((await drawing).html, /Switched/)
})

for (const command of [side, 'relay.showAllViews']) {
  test(command + ' offers both Markdown menus and draws the menu URI over the active editor', deadline, async (t) => {
    const { menus, commands } = manifest.contributes
    const { when } = menus['editor/title'].find((item) => item.command === command)
    const { submenu, when: explorer } = menus['explorer/context'][0]
    assert.deepEqual([when, explorer], ['resourceLangId == markdown', 'resourceLangId == markdown'])
    assert.ok(menus[submenu].some((item) => item.command === command))
    assert.equal(commands.find((item) => item.command === command).enablement, undefined)
    const editor = launch(t, { markdown: 'Just prose' })
    const uri = editor.files.uri('other file.md')
    editor.files.write(uri, shop)
    await editor.commands.get(command)(uri)
    if (command === side) {
      const { panel, first } = await ready(editor)
      assert.match(first.html, /Retry worker/)
      await panel.receive({ op: 'reveal', ticket: first.ticket, root: 0, path: 'shop' })
      assert.deepEqual(editor.revealed[0].slice(0, 2), [String(uri), -2])
    } else {
      const panel = editor.panels['relay.allViews']
      assert.equal(panel.title, 'Views · other file.md')
      await panel.until((html) => html.includes('<h1>4 diagrams'))
    }
  })

  test(command + ' reads the active custom tab without a text editor', deadline, async (t) => {
    const editor = launch(t, { markdown: shop })
    editor.focus()
    globalThis.relayEditorTest.window.tabGroups.activeTabGroup.activeTab = { input: { uri: editor.document.uri } }
    await editor.commands.get(command)()
    if (command === side) assert.match((await ready(editor)).first.html, /Retry worker/)
    else await editor.panels['relay.allViews'].until((html) => html.includes('<h1>4 diagrams'))
  })

  test(command + ' explains missing, non-Markdown and unreadable targets without opening a panel', async (t) => {
    const editor = launch(t, { markdown: shop })
    const open = editor.commands.get(command)
    await open(editor.open('', 'app.ts', 'file', 'typescript').uri)
    await open(editor.files.uri('missing.md'))
    editor.focus()
    await open()
    assert.deepEqual(editor.panels, {})
    assert.deepEqual(editor.dialogs, ['Open a Markdown file first.', 'Open a Markdown file first.'])
    assert.deepEqual(editor.warnings, ['Cannot open /missing.md. File not found'])
  })
}

test('closed documents reopen repeatedly and reveal source in its last column', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Original') })
  const { panel, first } = await preview(editor)
  editor.focus(editor.document, 3)
  const { uri } = editor.document
  for (const label of ['Second', 'Third']) {
    const drawing = rendered(panel)
    editor.close(editor.files.current(uri))
    editor.files.write(uri, diagram(label))
    const next = await drawing
    assert.match(next.html, new RegExp(label))
    assert.ok(panel.messages.every((message) => !message.clear))
    await panel.receive(reveal(first.ticket))
    assert.deepEqual(editor.revealed, [])
    await panel.receive(reveal(next.ticket))
    assert.deepEqual(editor.revealed.pop().slice(0, 2), [String(uri), 3])
  }
})

test('a deleted file keeps the drawing and recovers when recreated after closing', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Original') })
  const { panel, first } = await preview(editor)
  assert.match(first.html, /Original/)
  const { uri } = editor.document
  editor.files.write(uri, undefined)
  editor.close(editor.document)
  editor.setColors({})
  assert.deepEqual(panel.messages.slice(1), [
    { op: 'pending', clear: false, message: 'The file was deleted. Waiting for it to return.' },
  ])
  const drawing = rendered(panel)
  editor.files.write(uri, diagram('Restored'))
  assert.match((await drawing).html, /Restored/)
})

test('closing an untitled draft keeps the drawing through settings changes', deadline, async (t) => {
  const editor = launch(t, { markdown: '' })
  const draft = editor.open(diagram('Draft'), 'Untitled-1', 'untitled')
  editor.focus(draft)
  const { panel, first } = await preview(editor)
  assert.match(first.html, /Draft/)
  editor.close(draft)
  editor.setColors({})
  assert.deepEqual(panel.messages.slice(1), [
    { op: 'pending', clear: false, message: 'The untitled document was closed.' },
  ])
})

test('two quick disk changes supersede a read that fails late', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Original') })
  const { panel } = await preview(editor)
  const delayed = Promise.withResolvers()
  const { workspace } = globalThis.relayEditorTest
  t.mock.method(workspace, 'openTextDocument', () => delayed.promise, { times: 1 })
  editor.close(editor.document)
  const drawing = rendered(panel)
  editor.files.write(editor.document.uri, diagram('Intermediate'))
  editor.files.write(editor.document.uri, diagram('Latest'))
  assert.match((await drawing).html, /Latest/)
  delayed.reject(new Error('Old failure'))
  await delayed.promise.catch(() => {})
  assert.deepEqual(panel.messages.filter((m) => m.message), [])
})

test('an edit during drawing publishes only the new text', deadline, async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const editor = launch(t, { markdown: diagram('Original') })
  await editor.commands.get(side)()
  const opening = ready(editor)
  t.mock.timers.tick(1)
  editor.files.write(editor.document.uri, diagram('Replacement'))
  t.mock.timers.tick(150)
  const { first } = await opening
  assert.match(first.html, /Replacement/)
  assert.doesNotMatch(first.html, /Original/)
})

test('disposing during a read leaves the panel closed and stops following the file', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Original') })
  const { panel } = await preview(editor)
  const delayed = Promise.withResolvers()
  const { workspace } = globalThis.relayEditorTest
  const reads = t.mock.method(workspace, 'openTextDocument', () => delayed.promise)
  editor.close(editor.document)
  panel.dispose()
  editor.files.write(editor.document.uri, diagram('After'))
  delayed.resolve(await editor.files.read(editor.document.uri))
  await delayed.promise
  assert.equal(reads.mock.callCount(), 1)
  assert.deepEqual(panel.messages.map((m) => m.op), ['render'])
})

test('closing an unchanged file keeps the step, and edits of the reopened document are drawn', deadline, async (t) => {
  const editor = launch(t, { markdown: shop })
  const { panel, first } = await preview(editor)
  await panel.receive({ op: 'select', ticket: first.ticket, root: 0, path: 'shop.payments.retry', step: 'attempt' })
  editor.close(editor.document)
  const replacement = editor.files.current(editor.document.uri)
  assert.ok(replacement && !replacement.isClosed)
  replacement.version = 7
  // The preview takes over the reopened document once its read resolves.
  await new Promise(setImmediate)
  panel.active = true
  await editor.commands.get('relay.exportSvg')()
  assert.deepEqual(editor.dialogs, ['Export shop.payments.retry · attempt · light · wide?'])
  assert.deepEqual(panel.messages.map((m) => m.op), ['render'])
  await panel.receive({ op: 'reveal', ticket: first.ticket, root: 0, path: 'shop' })
  assert.equal(editor.revealed.length, 1)
  const edited = rendered(panel)
  editor.edit(shop.replace('Retry worker', 'Unsaved worker'), replacement)
  assert.match((await edited).html, /Unsaved worker/)
})

test('problems stay listed while the preview follows a closed file', deadline, async (t) => {
  const editor = launch(t, { markdown: '~~~mermaid\nflowchart LR\na[Open\n%%@relay 1\n~~~' })
  await editor.checked()
  await preview(editor)
  const before = editor.diagnostics.get(String(editor.document.uri))
  assert.equal(before.length, 1)
  editor.close(editor.document)
  const replacement = editor.files.current(editor.document.uri)
  await editor.checked(replacement)
  assert.deepEqual(editor.diagnostics.get(String(replacement.uri)), before)
})

test('a failure before the panel is ready is shown, and a changed setting tries again', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Original') })
  await editor.checked()
  const failure = Promise.withResolvers()
  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis.relayEditorTest.window, 'showErrorMessage', async (message) => failure.resolve(message))
  const { extensionPath } = editor.context
  editor.context.extensionPath = '/missing'
  await editor.commands.get(side)()
  const panel = editor.panels['relay.preview']
  assert.match(await failure.promise, /could not complete the operation/)
  const shown = panel.until((message) => message.op === 'error')
  await panel.receive({ op: 'ready' })
  assert.match((await shown).message, /Preview unavailable/)
  editor.context.extensionPath = extensionPath
  const drawing = rendered(panel)
  editor.setColors({})
  assert.match((await drawing).html, /Original/)
})

test('Reveal source uses the column that shows the file, not the active one', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Beside code') })
  editor.focus(editor.open('', 'app.ts', 'file', 'typescript'), 1)
  globalThis.relayEditorTest.window.visibleTextEditors.push({ document: editor.document, viewColumn: 2 })
  await editor.commands.get(side)(editor.document.uri)
  const { panel, first } = await ready(editor)
  await panel.receive(reveal(first.ticket))
  assert.equal(editor.revealed[0][1], 2)
})

test('switching the open preview drops the old watcher and its pending read', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('Old') })
  const { panel } = await preview(editor)
  const delayed = Promise.withResolvers()
  const { workspace } = globalThis.relayEditorTest
  t.mock.method(workspace, 'openTextDocument', () => delayed.promise, { times: 1 })
  editor.close(editor.document)
  const uri = editor.files.uri('new.md')
  editor.files.write(uri, diagram('New'))
  const drawing = rendered(panel)
  await editor.commands.get(side)(uri)
  assert.match((await drawing).html, /New/)
  delayed.resolve(await editor.files.read(editor.document.uri))
  await delayed.promise
  editor.files.write(editor.document.uri, undefined)
  const updated = rendered(panel)
  editor.files.write(uri, diagram('Updated'))
  assert.match((await updated).html, /Updated/)
  assert.equal(panel.title, 'Relay · new.md')
  assert.deepEqual(panel.messages.filter((m) => m.message), [])
})

test('closing the preview during a menu read prevents a late panel from opening', deadline, async (t) => {
  const editor = launch(t, { markdown: diagram('First') })
  const { panel } = await preview(editor)
  const delayed = Promise.withResolvers()
  const { workspace } = globalThis.relayEditorTest
  t.mock.method(workspace, 'openTextDocument', () => delayed.promise)
  const uri = editor.files.uri('later.md')
  const opening = editor.commands.get(side)(uri)
  panel.dispose()
  delayed.resolve(editor.open(diagram('Late'), 'later.md'))
  await opening
  assert.equal(editor.panels['relay.preview'], panel)
  assert.equal(panel.title, 'Relay · shop.md')
})
