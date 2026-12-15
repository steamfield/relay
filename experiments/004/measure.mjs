import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { arch, cpus, loadavg, platform, release, totalmem } from 'node:os';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, version as esbuild } from 'esbuild';
import { chromium } from 'playwright';
import { gateEntry } from './gate-source.mjs';

const dir = new URL('../../evidence/004/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir));
const record = (name, value) => writeFileSync(new URL(name + '.json', dir), JSON.stringify(value, null, 2) + '\n');
const size = data => ({
  raw: Buffer.byteLength(data), gzip: gzipSync(data, { level: 9 }).length, brotli: brotliCompressSync(data).length,
});
const css = readFileSync(new URL('./drawing.css', import.meta.url));
const bundles = {};
for (const [name, path, exportName] of [
  ['gate', gateEntry, 'createPlaybackGate'],
  ['local', new URL('./local-clock.mjs', import.meta.url).pathname, 'createLocalClock'],
]) {
  const built = await build({
    entryPoints: ['enhance.mjs'], bundle: true, minify: true, write: false, format: 'esm',
    platform: 'browser', target: 'es2022', metafile: true,
    plugins: [{
      name: 'clock',
      setup(builder) {
        builder.onResolve({ filter: /^rfc004:clock$/ }, () => ({ path: name, namespace: 'clock' }));
        builder.onLoad({ filter: /.*/, namespace: 'clock' }, () => ({
          contents: 'export { ' + exportName + ' as createClock } from ' + JSON.stringify(path),
          resolveDir: process.cwd(),
        }));
      },
    }],
  });
  bundles[name] = {
    code: built.outputFiles[0].text,
    inputs: Object.fromEntries(Object.entries(Object.values(built.metafile.outputs)[0].inputs)
      .map(([path, details]) => [path, details.bytesInOutput])),
  };
}

record('sizes', {
  css: size(css),
  code: Object.fromEntries(Object.entries(bundles).map(([name, { code, inputs }]) => [name, { ...size(code), inputs }])),
  payload: Object.fromEntries(['checkout', 'rr'].map(name => [
    name, Object.fromEntries(['writes', 'snapshots'].map(format => [
      format, size(JSON.stringify(JSON.parse(read(name + '-' + format + '.json')))),
    ])),
  ])),
});

const markup = '<figure><figcaption>Static poster</figcaption><svg viewBox="0 0 450 170"></svg>' +
  '<button data-play>Play</button><button data-select="saved">Select saved</button></figure>';
const server = createServer((request, response) => {
  const path = request.url;
  if (path === '/') {
    response.setHeader('Content-Type', 'text/html');
    response.end('<!doctype html><title>RFC 004</title><link rel="stylesheet" href="/style.css">' +
      markup + markup + '<div style="height:200vh"></div>');
  } else if (path === '/style.css') {
    response.setHeader('Content-Type', 'text/css');
    response.end(css);
  } else if (/^\/(gate|local)\.js$/.test(path)) {
    response.setHeader('Content-Type', 'text/javascript');
    response.end(bundles[path.slice(1, -3)].code);
  } else {
    response.statusCode = 404;
    response.end();
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const viewport = { width: 1120, height: 720 };
const page = await browser.newPage({ viewport });
page.on('pageerror', e => console.error(e));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const scenes = Object.fromEntries(['checkout', 'rr'].map(key => [key, JSON.parse(read(key + '-writes.json'))]));

async function prepare(name, sceneNames) {
  await page.goto(url);
  await page.evaluate(async ({ name, inputs }) => {
    const { mount } = await import('/' + name + '.js');
    window.mounted = inputs.map((scene, index) => mount(document.querySelectorAll('figure')[index], scene));
  }, { name, inputs: sceneNames.map(name => scenes[name]) });
}

try {
  const smoke = {};
  for (const name of Object.keys(bundles)) {
    await prepare(name, ['checkout']);
    const caption = page.locator('figcaption').first();
    assert.equal(await caption.textContent(), 'The API waits for the store');
    const selection = page.locator('[data-select]').first();
    await selection.focus();
    await page.keyboard.press('Enter');
    assert.equal(await caption.textContent(), 'The store confirms the write');
    assert.equal(await selection.evaluate(element => element === document.activeElement), true);
    await page.evaluate(() => {
      mounted[0].player.seek(6400);
      mounted[0].player.play();
    });
    await page.waitForFunction(() => mounted[0].player.sceneTime > 6480);
    const width = await page.locator('svg').first().evaluate(el => el.getBoundingClientRect().width);
    await page.setViewportSize({ width: 360, height: 720 });
    const narrow = await page.locator('svg').first().evaluate(el => el.getBoundingClientRect().width);
    assert.ok(width > narrow);
    assert.ok(await page.evaluate(() => mounted[0].player.sceneTime < 7100));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => mounted[0].player.sceneTime === 7100);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => mounted[0].player.sceneTime), 7100);
    await page.evaluate(() => {
      mounted[0].player.seek(6400);
      mounted[0].player.play();
    });
    await page.waitForFunction(() => mounted[0].player.sceneTime > 6430);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForFunction(() => scrollY > 200);
    await page.waitForTimeout(100);
    const frozen = await page.evaluate(() => mounted[0].player.sceneTime);
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => mounted[0].player.sceneTime), frozen);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(t => mounted[0].player.sceneTime > t, frozen);
    await page.evaluate(() => mounted[0].destroy());
    assert.equal(await caption.textContent(), 'Static poster');
    assert.equal(await page.locator('svg').first().locator('g').count(), 0);
    smoke[name] = { result: 'pass', frozen, widths: [width, narrow],
      checks: ['poster', 'keyboard selection and retained focus', 'live resize during reverse transfer',
        'live prefers-reduced-motion change settles reply', 'restoring motion stays paused',
        'native IntersectionObserver suspends and resumes', 'destroy restores the static caption and SVG'] };
    await page.setViewportSize(viewport);
  }
  record('browser-lifecycle', smoke);

  const runs = [];
  const machine = { platform: platform(), release: release(), arch: arch(), cpu: cpus()[0].model,
    logicalCpuCount: cpus().length, memoryBytes: totalmem(), browser: browser.version(),
    viewport, pacing: '60 Hz target via native-rAF frame selection', node: process.version, esbuild, playwright: '1.58.2' };
  for (let i = 0; i < 10; i++) {
    for (const name of i % 2 ? ['local', 'gate'] : ['gate', 'local']) {
      // Two copies of the longer story keep both clocks active for the full run.
      await prepare(name, ['rr', 'rr']);
      const before = await cdp.send('Performance.getMetrics');
      const startLoad = loadavg();
      const result = await page.evaluate(async ({ duration }) => {
        const gaps = [];
        const updateMs = [];
        const callbacksByFrame = [];
        let previous;
        let last;
        let callbackCount = 0;
        const nativeRequest = window.requestAnimationFrame.bind(window);
        const paced = new Map();
        let framePending = false;
        let nextId = 0;
        let deadline = -Infinity;
        function drain(time) {
          framePending = false;
          if (time + 0.6 >= deadline && paced.size) {
            deadline = time + 1000 / 60;
            for (const [id, callback] of [...paced]) {
              if (paced.delete(id)) callback(time);
            }
          }
          if (paced.size && !framePending) {
            framePending = true;
            nativeRequest(drain);
          }
        }
        function request(callback) {
          paced.set(++nextId, callback);
          if (!framePending) {
            framePending = true;
            nativeRequest(drain);
          }
          return nextId;
        }
        window.requestAnimationFrame = callback => request(time => {
          const start = performance.now();
          callback(time);
          if (last !== time) {
            last = time;
            updateMs.push(0);
            callbacksByFrame.push(0);
          }
          updateMs[updateMs.length - 1] += performance.now() - start;
          callbacksByFrame[callbacksByFrame.length - 1]++;
          callbackCount++;
        });
        window.cancelAnimationFrame = id => paced.delete(id);
        const begin = performance.now();
        const cursors = mounted.map(item => item.player);
        cursors.forEach(player => player.play());
        await new Promise(resolve => {
          function probe(time) {
            if (previous !== undefined) gaps.push(time - previous);
            previous = time;
            if (cursors.every(player => player.sceneTime === duration)) resolve();
            else if (performance.now() - begin > duration + 15000) resolve();
            else request(probe);
          }
          request(probe);
        });
        const ms = performance.now() - begin;
        const end = cursors.map(player => player.sceneTime);
        const completeCallbacks = callbackCount;
        await new Promise(resolve => setTimeout(resolve, 100));
        const callbacksAfterComplete = callbackCount - completeCallbacks;
        mounted.forEach(item => item.destroy());
        await new Promise(resolve => setTimeout(resolve, 100));
        return { ms, end, gaps, updateMs, callbacksByFrame, callbacksAfterComplete,
          callbacksAfterDestroy: callbackCount - completeCallbacks - callbacksAfterComplete };
      }, { duration: scenes.rr.total });
      const after = await cdp.send('Performance.getMetrics');
      const delta = key => after.metrics.find(x => x.name === key).value - before.metrics.find(x => x.name === key).value;
      assert.deepEqual(result.end, [20500, 20500]);
      assert.equal(result.callbacksAfterComplete, 0);
      assert.equal(result.callbacksAfterDestroy, 0);
      runs.push({ controller: name, repetition: i + 1, startLoad, endLoad: loadavg(),
        cdpMs: Object.fromEntries(['ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration', 'TaskDuration']
          .map(key => [key, delta(key) * 1000])), ...result });
      record('browser-runs', { machine, runs });
      console.log(name, i + 1, 'completed', Math.round(result.ms), 'ms', result.updateMs.length, 'update frames');
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
