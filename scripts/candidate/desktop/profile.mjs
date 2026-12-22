/** Owns a single disposable installation, its desktop process group and driver channel. */
import { execFileSync, spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { once } from 'node:events'
import { access, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const code = process.env.RELAY_CODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code'
const cli = process.env.RELAY_CLI ?? resolve(code, '../../Resources/app/bin/code')
const sandbox = '/usr/bin/sandbox-exec'
const profile = join(import.meta.dirname, 'offline.sb')
const { ELECTRON_RUN_AS_NODE, VSCODE_IPC_HOOK_CLI, ...env } = process.env

async function prepareDriver(root) {
  const driver = join(root, 'driver')
  await mkdir(driver)
  await cp(join(import.meta.dirname, 'driver/extension.cjs'), join(driver, 'extension.cjs'))
  await writeFile(
    join(driver, 'package.json'),
    JSON.stringify({
      name: 'relay-desktop-driver',
      publisher: 'relay-local',
      version: '0.0.1',
      engines: { vscode: '^1.150.0' },
      activationEvents: ['*'],
      main: './extension.cjs',
      capabilities: { untrustedWorkspaces: { supported: true } },
    }),
  )
}

async function prepare(root, trusted) {
  await prepareDriver(root)
  const workspace = join(root, 'workspace')
  await mkdir(workspace)
  await mkdir(join(root, 'data/User'), { recursive: true })
  await writeFile(
    join(root, 'data/User/settings.json'),
    JSON.stringify({
      'security.workspace.trust.startupPrompt': trusted ? 'once' : 'never',
      'security.workspace.trust.banner': 'never',
      'window.dialogStyle': 'custom',
      'files.simpleDialog.enable': true,
      'workbench.colorTheme': 'Dark Modern',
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
  for (const name of ['shop.md', 'relay-walkthrough.md'])
    await cp(join('Examples', name), join(workspace, name))
}

async function until(description, observe) {
  const end = Date.now() + 18000
  do {
    const observed = await observe()
    if (observed) return observed
    await delay(100)
  } while (Date.now() < end)
  throw Error('Timed out waiting for ' + description)
}

async function request(root, command) {
  const response = join(root, 'response.json')
  await rm(response, { force: true })
  await writeFile(join(root, 'request-tmp.json'), command)
  await rename(join(root, 'request-tmp.json'), join(root, 'request.json'))
  const reply = await until(command, () =>
    readFile(response, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
    }),
  )
  const { value, error } = JSON.parse(reply)
  if (error) throw Error(error)
  return value
}

async function side(page, selector) {
  return until(selector, async () => {
    for (const frame of page.frames()) {
      try {
        if (await frame.locator(selector).first().isVisible()) return frame
      } catch (error) {
        // VS Code replaces the previous preview frame while opening a new one.
        if (!frame.isDetached()) throw error
      }
    }
  })
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
    return true
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
    return false
  }
}

function running(pid) {
  return execFileSync('ps', ['-axo', 'pgid=,state='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .some((line) => {
      const [group, state] = line.trim().split(/\s+/)
      return Number(group) === pid && !state.startsWith('Z')
    })
}

async function stop(pid) {
  if (!pid || !signalGroup(pid, 'SIGTERM')) return
  const deadline = Date.now() + 3000
  while (running(pid) && Date.now() < deadline) await delay(100)
  if (running(pid)) signalGroup(pid, 'SIGKILL')
  await until('Code process group exit', () => !running(pid))
}

function start(root, flags) {
  // Electron's nested sandbox crashes its GPU and network services under sandbox-exec.
  return spawn(
    sandbox,
    [
      '-f',
      profile,
      code,
      ...flags,
      '--no-sandbox',
      '--remote-debugging-port=0',
      '--remote-debugging-address=127.0.0.1',
      '--skip-welcome',
      '--skip-release-notes',
      '--new-window',
      '--extensionDevelopmentPath=' + join(root, 'driver'),
      join(root, 'workspace'),
    ],
    { detached: true, env: { ...env, RELAY_DESKTOP_TEST: root }, stdio: ['ignore', 'ignore', 'pipe'] },
  )
}

async function rejectWhenAborted(signal) {
  if (!signal.aborted) await once(signal, 'abort')
  throw signal.reason
}

async function desktop(root, flags, signal, check) {
  const child = start(root, flags)
  let startup = ''
  child.stderr.on('data', (chunk) => {
    startup = (startup + chunk).slice(-4000)
  })
  let failure
  child.once('error', (error) => {
    failure = error
  })
  let browser
  async function connectAndCheck() {
    const endpoint = await until('sandbox-exec DevTools', () => {
      if (failure) throw failure
      if (child.exitCode !== null || child.signalCode) throw Error('VS Code exited under sandbox-exec')
      return startup.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/\S+)/)?.[1]
    })
    browser = await chromium.connectOverCDP(endpoint)
    const page = await until('workbench', () =>
      browser
        .contexts()
        .flatMap((c) => c.pages())
        .find((tab) => tab.url().includes('workbench')),
    )
    page.setDefaultTimeout(12000)
    await check({
      page,
      root,
      until,
      request: (command) => request(root, command),
      side: (selector) => side(page, selector),
    })
  }
  try {
    await Promise.race([connectAndCheck(), rejectWhenAborted(signal)])
  } catch (cause) {
    throw Error(`VS Code under sandbox-exec -f ${profile} failed. ${cause.message}\n${startup}`, { cause })
  } finally {
    try {
      await browser?.close()
    } finally {
      await stop(child.pid)
    }
  }
}

/**
 * Runs one trust mode with its own CLI, cache and desktop windows.
 * @param signal - Closes VS Code and removes the profile when aborted.
 * @throws {Error} When VS Code is missing, the run is aborted, sandbox startup fails, a check fails or cleanup fails.
 */
export async function withProfile(trusted, signal, check) {
  for (const path of [code, cli]) {
    await access(path, constants.X_OK).catch((cause) => {
      throw Error(`VS Code executable unavailable at ${path}`, { cause })
    })
  }
  const root = await mkdtemp(join(tmpdir(), 'relay-desktop-'))
  const flags = ['--user-data-dir=' + join(root, 'data'), '--extensions-dir=' + join(root, 'extensions')]
  try {
    await prepare(root, trusted)
    const run = (...args) =>
      execFileSync(sandbox, ['-f', profile, cli, ...flags, ...args], {
        env,
        encoding: 'utf8',
        timeout: 30000,
        stdio: 'pipe',
      }).trim()
    await check(
      (...args) => {
        signal.throwIfAborted()
        return run(...args)
      },
      (stage) => desktop(root, flags, signal, stage),
    )
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  }
}
