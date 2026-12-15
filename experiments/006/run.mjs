import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright-core';

const mode = process.argv[2] ?? 'normal';
assert(['normal', 'reverse', 'claim', 'stale', 'disabled', 'side-only'].includes(mode), 'Unknown run mode');
const root = await mkdtemp(join(tmpdir(), 'relay-006-'));
const workspace = join(root, 'workspace');
const data = join(root, 'data');
const examples = resolve('../../Examples');
const code = process.env.RELAY_CODE ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const mixed = 'relay-walkthrough.md';
const unicode = 'unicode.md';
const shop = 'shop.md';
const output = (test, result) => console.log(JSON.stringify({test, result}));
let child;
let browser;

async function until(test, fn, timeout = 12000) {
  const end = Date.now() + timeout;
  let last;
  do {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await delay(150);
  } while (Date.now() < end);
  throw new Error(`Timed out: ${test}`, {cause: last});
}

async function request(command, rest = {}) {
  const response = join(root, 'response.json');
  await rm(response, {force: true});
  await writeFile(join(root, 'request-tmp.json'), JSON.stringify({command, ...rest}));
  await rename(join(root, 'request-tmp.json'), join(root, 'request.json'));
  const result = await until(command || rest.name, async () => JSON.parse(await readFile(response, 'utf8')));
  if (result.error) throw new Error(result.error);
  return result.value;
}

async function inspect(page, selector) {
  for (const frame of page.frames()) {
    const result = await frame.evaluate(sel => {
      if (!document.querySelector(sel)) return null;
      const group = document.querySelector('[data-relay-group="shop"]');
      return {
        source: document.body.dataset.source,
        lines: [...document.querySelectorAll('figure[data-relay-line]')].map(figure => Number(figure.dataset.relayLine)),
        peer: [...document.querySelectorAll('[data-peer-claim]')].map(el => el.textContent),
        connected: group ? [...group.querySelectorAll('figure')].filter(el => el.isConnected)
          .map(el => el.dataset.relayView) : [],
        mermaid: [...document.querySelectorAll('svg')].filter(svg => !svg.closest('figure[data-relay-line]'))
          .map(svg => svg.getAttribute('aria-roledescription')).filter(Boolean),
        sequenceLabels: [...document.querySelectorAll('svg[aria-roledescription="sequence"] text')]
          .map(el => el.textContent.trim()),
        theme: document.body.getAttribute('data-vscode-theme-kind'),
        revision: Number(document.body.dataset.version) || undefined,
      };
    }, selector).catch(() => null);
    if (result) return {frame, result};
  }
}

const merchandise = ['shop', 'shop.payments', 'shop.payments.retry', 'shop.orders'];
const nativeSelector = 'body .code-line';
const sideSelector = 'body[data-source]';
const {ELECTRON_RUN_AS_NODE, VSCODE_IPC_HOOK_CLI, ...desktopEnv} = process.env;

try {
  await mkdir(workspace);
  await mkdir(join(data, 'User'), {recursive: true});
  await writeFile(join(data, 'User', 'settings.json'), JSON.stringify({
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
  }));
  await cp(join(examples, mixed), join(workspace, mixed));
  await cp(join(examples, shop), join(workspace, shop));
  await writeFile(join(workspace, unicode),
    '> ```mermaid\n> flowchart LR\n> %%@relay 1\n> %% 🧪 café INVALID\n> ```\n');

  const reservation = createServer();
  await new Promise(done => reservation.listen(0, '127.0.0.1', done));
  const port = reservation.address().port;
  await new Promise(done => reservation.close(done));
  const start = Date.now();
  const paths = mode === 'disabled' ? [] : [
    `--extensionDevelopmentPath=${resolve('.')}`,
    `--extensionDevelopmentPath=${resolve('peer')}`,
  ];
  child = spawn(code, [
    `--user-data-dir=${data}`, `--extensions-dir=${join(root, 'extensions')}`,
    `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1',
    '--skip-welcome', '--skip-release-notes', '--new-window',
    ...(mode === 'reverse' ? paths.reverse() : paths),
    workspace, ...(mode === 'disabled' ? [join(workspace, mixed)] : []),
  ], {
    env: {...desktopEnv, RELAY_SPIKE_ROOT: root, RELAY_SPIKE_MODE: mode},
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let startupErrors = '';
  child.stderr.on('data', chunk => { startupErrors = (startupErrors + chunk).slice(-4000); });
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    await until('desktop DevTools', async () => (await fetch(`${endpoint}/json/version`)).ok, 18000);
  } catch (error) {
    throw new Error(startupErrors.replaceAll(root, '<isolated-root>'), {cause: error});
  }
  browser = await chromium.connectOverCDP(endpoint);
  const page = await until('VS Code workbench', () => browser.contexts().flatMap(c => c.pages())
    .find(tab => tab.url().includes('workbench')));
  page.setDefaultTimeout(7000);
  output('desktopStartupMs', Date.now() - start);
  const desktop = await (await fetch(`${endpoint}/json/version`)).json();
  output('desktop', {engine: desktop.Browser, viewport: await page.evaluate(() => [innerWidth, innerHeight])});
  if (mode === 'disabled') {
    await page.getByRole('tab', {name: mixed}).waitFor();
    await page.getByRole('button', {name: /^Open Preview to the Side/}).click();
    const {result} = await until('native sequence without experiment', async () => {
      const view = await inspect(page, nativeSelector);
      if (view?.result.mermaid.includes('sequence')) return view;
    });
    output('withoutDevelopmentExtensions', result);
    assert.deepEqual(result.lines, []);
    assert.deepEqual(result.mermaid, ['flowchart-v2', 'flowchart-v2', 'flowchart-v2', 'sequence']);
  } else {
    const init = await request('status');
    output('host', {version: init.version, trusted: init.trusted, builtInActive: init.builtInActive});
    assert.equal(init.trusted, false);
    const builtin = 'vscode.mermaid-markdown-features';
    const peer = 'relay-spike.relay-markdown-peer';
    output('explicitActivation', await request('activate', {order: mode === 'reverse' ? [peer, builtin] : [builtin, peer]}));
    await request('', {name: mixed});
    await request('markdown.showPreviewToSide');
    const native = await until('mixed preview and ordinary sequence', async () => {
      const view = await inspect(page, nativeSelector);
      if (view?.result.mermaid.includes('sequence') &&
          (mode !== 'side-only' || view.result.mermaid.length === 4)) return view.result;
    });
    output('nativeMixed', native);
    const lostOwnership = mode === 'claim';
    const stockPreview = mode === 'side-only';
    assert.deepEqual(native.lines, lostOwnership || stockPreview ? [] : [5, 15, 41]);
    assert.deepEqual(native.peer, lostOwnership ? Array(3).fill('PEER_OWNS_MARKED_FENCE') : []);
    assert.deepEqual(native.mermaid, stockPreview
      ? ['flowchart-v2', 'flowchart-v2', 'flowchart-v2', 'sequence']
      : ['sequence']);
    for (const label of ['Mailer', 'Provider', 'Receipt', 'Accepted']) assert(native.sequenceLabels.includes(label), label);

    if (!lostOwnership && !stockPreview) {
      output('nativeEdit', await request('', {name: mixed, text: 'Unsaved introduction.\n\n'}));
      const dirty = await until('native unsaved fence positions', async () => {
        const view = await inspect(page, nativeSelector);
        if (view?.result.lines[0] === 7) return view.result;
      });
      output('nativeDirty', dirty);
      assert.deepEqual(dirty.lines, [7, 17, 43]);
      assert.deepEqual(dirty.mermaid, ['sequence']);
      assert.deepEqual(dirty.sequenceLabels, native.sequenceLabels);

      await request('', {name: shop});
      const grouped = await until('native grouped shop', async () => {
        const view = await inspect(page, nativeSelector);
        if (view?.result.connected.length) return view.result;
      });
      output('nativeGrouped', grouped);
      assert.deepEqual(grouped.lines, [5, 32, 44, 67]);
      assert.deepEqual(grouped.connected, merchandise);
      assert.deepEqual(grouped.mermaid, []);
    }

    await request('', {name: mixed, text: 'slow-control\n\n'});
    await request('relaySpike.preview');
    await request('', {name: shop});
    const side = await until('side shop', async () => {
      const view = await inspect(page, sideSelector);
      if (view?.result.source === shop) return view.result;
    });
    assert.deepEqual(side.connected, merchandise);
    assert.deepEqual(side.lines, [5, 32, 44, 67]);
    output('sideGrouped', side);
    await delay(1600);
    const settled = (await inspect(page, sideSelector)).result;
    output('sideAfterSlowResult', settled);
    assert.deepEqual(settled, side, 'Slow result overwrote the active preview');

    await request('theme', {theme: 'Light Modern'});
    const light = await until('side light theme', async () => {
      const view = await inspect(page, sideSelector);
      if (view?.result.theme === 'vscode-light') return view.result;
    });
    assert.deepEqual(light, {...side, theme: 'vscode-light'});
    output('sideTheme', light);

    await page.context().setOffline(true);
    await page.emulateMedia({reducedMotion: 'reduce'});
    const editedShop = await request('', {name: shop, text: '\nUnsaved offline edit.\n', append: true});
    assert.equal(editedShop.dirty, true);
    const {frame: offlineFrame, result: offlineSide} = await until('offline side preview refresh', async () => {
      const view = await inspect(page, sideSelector);
      if (view?.result.source === shop && view.result.revision === editedShop.version) return view;
    });
    assert.deepEqual(offlineSide.connected, merchandise);
    const offline = await offlineFrame.evaluate(() => ({
      online: navigator.onLine,
      svgCount: document.querySelectorAll('svg').length,
      animations: document.getAnimations().length,
    }));
    output('sideWebviewOffline', {...offline, revision: offlineSide.revision, views: offlineSide.connected});
    assert.deepEqual(offline, {online: false, svgCount: 4, animations: 0});
    await page.context().setOffline(false);

    // Click close only on the experimentally created tab; repeat via the public command.
    await request('', {name: mixed});
    const tab = page.getByRole('tab', {name: /^Relay Spike/});
    await tab.getByLabel('Close').click({timeout: 5000});
    await until('closed side', async () => (await tab.count()) === 0);
    await delay(1600);
    const closed = await request('status');
    const discarded = closed.trace.some(record => record.result === 'discarded' && record.name === mixed);
    const disposed = closed.trace.some(record => record.result === 'disposed' && record.name === mixed);
    output('staleAndDisposed', {discarded, disposed});
    assert(discarded && disposed);

    await request('', {name: unicode});
    await request('relaySpike.preview');
    const {frame, result} = await until('reopened side with Unicode diagnostic', async () => {
      const view = await inspect(page, sideSelector);
      if (view?.result.source === unicode) return view;
    });
    output('sideReopen', result);
    assert.deepEqual(result.lines, [1]);
    const button = frame.getByRole('button', {name: 'Reveal Unicode diagnostic'});
    await button.focus();
    await page.keyboard.press('Enter');
    const selected = await until('Unicode range revealed', async () => {
      const state = await request('status');
      if (state.selectedText === 'INVALID') return state;
    });
    output('unicodeSelection', {active: selected.active, selection: selected.selection, text: selected.selectedText});
    assert.equal(selected.active, unicode);
    assert.deepEqual(selected.selection, [3, 13, 20]);
    if (lostOwnership) throw new Error('Relay ownership lost: PEER_OWNS_MARKED_FENCE (expected negative control)');
  }
} catch (error) {
  console.error(error.message.replaceAll(root, '<isolated-root>'));
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM');
    if (!await Promise.race([new Promise(done => child.once('exit', () => done(true))), delay(3000).then(() => false)])) {
      child.kill('SIGKILL');
      await new Promise(done => child.once('exit', done));
    }
  }
  await browser?.close();
  await rm(root, {recursive: true, force: true, maxRetries: 3});
  output('isolatedProfileRemoved', true);
}
