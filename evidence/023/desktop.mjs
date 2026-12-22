import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const claim = process.argv.includes('--claim')

const root = await mkdtemp(join(tmpdir(), 'relay-023-'))
const workspace = join(root, 'workspace')
const data = join(root, 'data')
const examples = resolve('Examples')
const code = process.env.RELAY_CODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code'
const mixed = 'relay-walkthrough.md'

const shop = 'shop.md'
const output = (test, result) => console.log(JSON.stringify({ test, result }))
let child
let browser

async function until(test, fn, timeout = 12000) {
  const end = Date.now() + timeout
  let last
  do {
    try {
      const value = await fn()
      if (value) return value
    } catch (error) {
      last = error
    }
    await delay(150)
  } while (Date.now() < end)
  throw new Error(`Timed out: ${test}`, { cause: last })
}

async function request(command, rest = {}) {
  const response = join(root, 'response.json')
  await rm(response, { force: true })
  await writeFile(join(root, 'request-tmp.json'), JSON.stringify({ command, ...rest }))
  await rename(join(root, 'request-tmp.json'), join(root, 'request.json'))
  const result = await until(command || rest.name, async () => JSON.parse(await readFile(response, 'utf8')))
  if (result.error) throw new Error(result.error)
  return result.value
}

const cli = process.env.RELAY_CLI ?? resolve(code, '../../Resources/app/bin/code')
const { ELECTRON_RUN_AS_NODE, VSCODE_IPC_HOOK_CLI, ...env } = process.env
const flags = ['--user-data-dir=' + data, '--extensions-dir=' + join(root, 'extensions')]
function run(...args) {
  return execFileSync(cli, [...flags, ...args], { env, encoding: 'utf8', timeout: 30000 }).replaceAll(
    root,
    '<temp>',
  )
}
let page
async function side(selector) {
  return until(selector, async () => {
    for (const frame of page.frames()) {
      if (await frame.locator(selector).count()) return frame
    }
  })
}
async function snapshot(label, frame) {
  const data = await frame.evaluate(() => ({
    target: document.querySelector('#target')?.innerText,
    roots: document.querySelectorAll('[data-relay-block]').length,
    figures: document.querySelectorAll('figure.relay-figure').length,
    players: document.querySelectorAll('.relay-play').length,
    sequence: document.querySelector('main').innerText.includes('sequenceDiagram'),
    errors: document.querySelector('#errors')?.innerText,
    theme: document.body.dataset.vscodeThemeKind,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }))
  output(label, data)
  return data
}
async function readStatus(key, expected) {
  const state = await until(key + '=' + expected, async () => {
    const status = await request('status')
    if (status[key] === expected) return status
  })
  return state
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM')
    if (
      !(await Promise.race([
        new Promise((done) => child.once('exit', () => done(true))),
        delay(3000).then(() => false),
      ]))
    ) {
      child.kill('SIGKILL')
      await new Promise((done) => child.once('exit', done))
    }
  }
  await browser?.close()
}
try {
  await mkdir(workspace)
  await mkdir(join(data, 'User'), { recursive: true })
  await writeFile(
    join(data, 'User', 'settings.json'),
    JSON.stringify({
      'security.workspace.trust.startupPrompt': 'never',
      'security.workspace.trust.banner': 'never',
      'telemetry.telemetryLevel': 'off',
      'update.mode': 'none',
      'extensions.autoCheckUpdates': false,
      'extensions.autoUpdate': false,
      'window.restoreWindows': 'none',
      'workbench.startupEditor': 'none',
      'workbench.enableExperiments': false,
      'git.enabled': false,
      'files.hotExit': 'off',
    }),
  )
  for (const name of [shop, mixed]) await cp(join(examples, name), join(workspace, name))
  await cp(join(examples, shop), join(workspace, 'duplicate.md'))
  await writeFile(
    join(workspace, 'unicode.md'),
    '> ```mermaid\r\n> flowchart LR\r\n>   a[🍎] --> provider[Mail]\r\n>   %%@relay 1\r\n>   %%@step send "Deliver"\r\n>   %%@send a -> provder\r\n> ```\r\n',
  )
  await writeFile(join(workspace, 'insert.md'), '')
  await writeFile(join(workspace, 'notes.txt'), 'No Markdown here.')
  output(
    'installed',
    run('--install-extension', resolve('evidence/023/relay-diagrams-0.1.0.vsix'), '--force').trim(),
  )
  assert.match(run('--list-extensions'), /relay-local.relay-diagrams/)
  const reservation = createServer()
  await new Promise((done) => reservation.listen(0, '127.0.0.1', done))
  const port = reservation.address().port
  await new Promise((done) => reservation.close(done))
  child = spawn(
    code,
    [
      ...flags,
      '--remote-debugging-port=' + port,
      '--remote-debugging-address=127.0.0.1',
      '--skip-welcome',
      '--skip-release-notes',
      '--new-window',
      '--extensionDevelopmentPath=' + resolve('evidence/023/driver'),
      ...(claim ? ['--extensionDevelopmentPath=' + resolve('experiments/006/peer')] : []),
      workspace,
    ],
    {
      env: { ...env, RELAY_DESKTOP_TEST: root, RELAY_SPIKE_MODE: claim ? 'claim' : 'normal' },
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  )
  let startup = ''
  child.stderr.on('data', (chunk) => {
    startup = (startup + chunk).slice(-3000)
  })
  const endpoint = 'http://127.0.0.1:' + port
  await until('desktop', async () => (await fetch(endpoint + '/json/version')).ok, 18000).catch((error) => {
    throw new Error(startup.replaceAll(root, '<temp>'), { cause: error })
  })
  browser = await chromium.connectOverCDP(endpoint)
  page = await until('workbench', () =>
    browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((tab) => tab.url().includes('workbench')),
  )
  page.setDefaultTimeout(5500)
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /relay|worker|panel\.js/i.test(msg.text()))
      console.error(msg.text().replaceAll(root, '<temp>').slice(0, 450))
  })
  const initial = await request('status')
  assert.equal(initial.installed, true)
  output('host', initial)
  assert.equal(initial.trusted, false)
  if (claim) await request('peer')
  await request('open', { name: mixed })
  await request('markdown.showPreviewToSide')
  const standard = await side('svg[aria-roledescription=sequence]')
  const native = await standard.evaluate(() => ({
    mermaid: [...document.querySelectorAll('svg[aria-roledescription]')].map((s) =>
      s.getAttribute('aria-roledescription'),
    ),
    claims: document.querySelectorAll('[data-peer-claim]').length,
  }))
  output('native', native)
  assert.deepEqual(native, {
    mermaid: claim ? ['sequence'] : ['flowchart-v2', 'flowchart-v2', 'flowchart-v2', 'sequence'],
    claims: claim ? 3 : 0,
  })
  await request('open', { name: mixed })
  await request('relay.openSidePreview')
  let frame = await side('[data-relay-block="2"]')
  const first = await snapshot('preview', frame)
  assert.deepEqual([first.roots, first.figures, first.players, first.sequence], [3, 3, 2, true])
  await request('edit', { from: 'worker -> provider "Busy"', to: 'worker -> provder "Busy"' })
  await frame.locator('#errors button').first().waitFor()
  const broken = await request('status')
  output('unsaved', broken)
  assert.deepEqual(broken.diagnostics, [{ text: 'provder', line: 25, column: 20, code: 'E_REFERENCE' }])
  await frame.locator('#errors button').first().focus()
  await page.keyboard.press('Enter')
  await readStatus('text', 'provder')
  assert.deepEqual(await request('actions'), [])
  output('ambiguousRepairSuppressed', true)
  await request('undo')
  await frame.locator('[data-relay-block="2"]').waitFor()
  await request('edit', { from: 'queue -> worker "Receipt"', to: 'queue -> worer "Receipt"' })
  await frame.locator('#errors button').first().click()
  await readStatus('text', 'worer')
  await request('fix')
  await frame.locator('[data-relay-block="2"]').waitFor()
  assert.deepEqual((await request('status')).diagnostics, [])
  await request('undo')
  await frame.locator('#errors button').first().waitFor()
  assert.equal((await request('status')).diagnostics[0].text, 'worer')
  output('quickFixAndUndo', true)
  await request('open', { name: shop })
  await frame.getByRole('button', { name: 'Explore Payments', exact: true }).click()
  await frame.getByRole('button', { name: 'Explore Retries', exact: true }).click()
  await frame.getByRole('button', { name: 'Attempt', exact: true }).click()
  await frame.getByText('shop.payments.retry · attempt', { exact: true }).waitFor()
  assert.equal((await request('status')).offset, 0)
  const nested = await snapshot('nested', frame)
  assert.equal(nested.figures, 4)
  await frame.getByText('Reveal source', { exact: true }).click()
  await readStatus('text', 'shop.payments.retry')
  await request('theme')
  await frame
    .locator('body[data-vscode-theme-kind="vscode-light"] main:not([inert]) figure[data-theme=light]:visible')
    .first()
    .waitFor()
  await page.context().setOffline(true)
  await request('edit', { from: 'Retry worker', to: 'Offline worker' })
  await frame
    .locator('main:not([inert])')
    .getByText('Offline worker', { exact: true })
    .first()
    .waitFor({ state: 'attached' })
  const offline = await snapshot('unsavedOffline', frame)
  assert.equal(await frame.evaluate(() => navigator.onLine), false)
  assert.equal(offline.target, nested.target)
  await page.context().setOffline(false)
  await request('open', { name: 'notes.txt' })
  await frame.getByText('Open a Markdown file to continue.', { exact: true }).waitFor()
  assert.equal(await frame.locator('main').innerText(), '')
  await request('open', { name: 'duplicate.md' })
  await frame.getByText('shop · poster', { exact: true }).waitFor()
  await request('edit', { from: '%%@view shop.payments.retry', to: '%%@view shop.payments.retrz' })
  await frame.locator('#errors button').first().click()
  const path = await readStatus('text', 'retrz')
  output('brokenPath', path)
  assert.equal(path.diagnostics[0].code, 'E_REFERENCE')
  await frame.getByRole('button', { name: 'Explore Orders', exact: true }).click()
  await frame.getByText('shop.orders · poster', { exact: true }).waitFor()
  await request('open', { name: 'unicode.md' })
  await frame.locator('#errors button').first().click()
  const unicode = await readStatus('text', 'provder')
  output('unicode', unicode)
  assert.equal(unicode.diagnostics[0].line, 5)
  await request('open', { name: 'insert.md' })
  await request('relay.insertDiagram')
  await frame.locator('main:not([inert]) .relay-play').waitFor()
  await request('undo')
  await frame.locator('main figure').waitFor({ state: 'detached' })
  output('insertUndo', true)
  await request('open', { name: shop })
  const tab = page.getByRole('tab', { name: /^Relay · shop/ })
  await tab.getByLabel('Close').click()
  await until('closed', async () => !(await tab.count()))
  await request('open', { name: shop })
  await request('relay.openSidePreview')
  frame = await side('.relay-enter[aria-label="Explore Payments"]')
  const reopened = await snapshot('reopened', frame)
  assert.equal(reopened.target, 'shop · poster')
  await stop()
  output('uninstalled', run('--uninstall-extension', 'relay-local.relay-diagrams').trim())
  assert.doesNotMatch(run('--list-extensions'), /relay-local.relay-diagrams/)
} catch (error) {
  if (page)
    for (const frame of page.frames()) {
      if (await frame.locator('#target').count())
        console.error((await frame.locator('body').innerText()).slice(0, 360))
    }
  throw error
} finally {
  await stop()
  await rm(root, { recursive: true, force: true, maxRetries: 3 })
  output('isolatedProfileRemoved', true)
}
