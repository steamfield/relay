import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { encode, stories } from './fixtures.mjs';
import { sample } from './sample.mjs';
import { createLocalClock } from './local-clock.mjs';
import { createPlayer } from './player.mjs';
import { gateEntry } from './gate-source.mjs';

const checkout = encode(stories.checkout, 'writes');
const rr = encode(stories.rr, 'writes');
const at = (scene, t) => sample(scene, t);
const fact = (state, detail = null, owner = null) => ({ state, detail, owner });
assert.deepEqual(at(checkout, 3899).facts,
  { app: fact('idle'), api: fact('running'), jobs: fact('idle') });
assert.deepEqual(at(checkout, 3900).facts,
  { app: fact('idle'), api: fact('waiting', 'Awaiting write'), jobs: fact('running') },
  'checkout applies the writes exactly at 3900 ms');
assert.deepEqual(at(checkout, 3900).outcomes.map(s => [s.from, s.to]), [['api', 'jobs']]);
assert.deepEqual(at(checkout, 6750).flights, [
  { from: 'jobs', to: 'api', label: 'Saved', tone: null, route: 'api>jobs', reverse: true,
    length: 140, distance: 70, routeOffset: 70 },
]);
assert.deepEqual(at(checkout, 6400).flights.map(s => [s.distance, s.routeOffset]), [[0, 140]]);
assert.deepEqual(at(checkout, 7100).facts,
  { app: fact('idle'), api: fact('done'), jobs: fact('done') });
assert.deepEqual(at(rr, 350).flights.map(s => [s.from, s.to, s.distance]),
  [['one', 'mini', 50], ['one', 'linux', 70], ['one', 'spare', 90]]);
assert.deepEqual(at(rr, 350).facts,
  Object.fromEntries(stories.rr.nodes.map(id => [id, fact('idle')])));
assert.deepEqual(at(rr, 3200).facts,
  { one: fact('running', 'Three tasks'), two: fact('waiting', 'Retry pending'),
    three: fact('waiting', 'Retry pending'), four: fact('idle'), mini: fact('running', 'test-api', 'one'),
    linux: fact('done', 'test-web passed', 'one'), spare: fact('running', 'test-jobs', 'one') });
assert.deepEqual(at(rr, 7700).facts.linux, fact('idle'));
assert.deepEqual(at(rr, 9900).outcomes.map(s => [s.from, s.to, s.reverse]),
  [['mini', 'one', true], ['linux', 'one', true], ['spare', 'one', true]]);
assert.deepEqual(at(rr, 14800).facts.mini, fact('running', null, 'two'));
assert.deepEqual(at(rr, 14800).facts.three, fact('waiting', 'Retry pending'));
assert.deepEqual(at(rr, 14800).outcomes.map(s => [s.to, s.label, s.tone]), [['mini', 'Locked', 'blocked']]);
assert.deepEqual(at(rr, 14800).flights.map(s => [s.to, s.distance]), [['linux', 0]]);
assert.deepEqual(at(rr, 15500).outcomes.map(s => [s.to, s.label, s.tone]),
  [['mini', 'Locked', 'blocked'], ['linux', 'Lock', null]]);
assert.deepEqual(at(rr, 15500).facts.linux, fact('running', null, 'three'));
assert.deepEqual(at(rr, 15500).flights, []);
assert.deepEqual(at(rr, 18000).facts.spare, fact('running', null, 'four'));

const data = new URL('../../evidence/004/', import.meta.url);
const record = (name, value) => writeFileSync(new URL(name + '.json', data), JSON.stringify(value, null, 2) + '\n');
const seekTraces = {};
for (const [name, story] of Object.entries(stories)) {
  const writes = encode(story, 'writes');
  const snapshots = encode(story, 'snapshots');
  const boundaries = writes.steps.flatMap(step => [step.start, ...step.timed.map(phase => phase.arrive)]);
  const times = [...new Set(boundaries.flatMap(t => [t - 1, t, t + 1]).concat([writes.total, 350, writes.poster]))];
  // Reproducible non-monotonic seek order.
  let seed = 4004;
  for (let i = times.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [times[i], times[j]] = [times[j], times[i]];
  }
  seekTraces[name] = times.map(t => {
    const frame = at(writes, t);
    assert.deepEqual(at(snapshots, t), frame, name + ' seek at ' + t);
    return { requested: t, ...frame };
  });
  for (const scene of [writes, snapshots]) {
    assert.deepEqual(sample(JSON.parse(JSON.stringify(scene)), scene.poster), at(writes, writes.poster));
    record(name + '-' + scene.format, scene);
  }
}
record('seek-traces', seekTraces);

const compiled = await build({ entryPoints: [gateEntry], bundle: true, write: false, format: 'esm' });
const { createPlaybackGate } = await import('data:text/javascript;base64,' +
  Buffer.from(compiled.outputFiles[0].text).toString('base64'));

function fakeBrowser() {
  let time = 0;
  let id = 0;
  let visible = true;
  let allowed = true;
  const callbacks = new Map();
  const observers = new Set();
  const visibility = new Set();
  const motionListeners = new Set();
  globalThis.document = {
    get visibilityState() { return visible ? 'visible' : 'hidden'; },
    addEventListener(type, callback) { assert.equal(type, 'visibilitychange'); visibility.add(callback); },
    removeEventListener(type, callback) { assert.equal(type, 'visibilitychange'); visibility.delete(callback); },
  };
  globalThis.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target) { this.target = target; observers.add(this); }
    disconnect() { observers.delete(this); }
  };
  globalThis.requestAnimationFrame = callback => { callbacks.set(++id, callback); return id; };
  globalThis.cancelAnimationFrame = id => callbacks.delete(id);
  return {
    motion: {
      get: () => allowed,
      subscribe(callback) { motionListeners.add(callback); return () => motionListeners.delete(callback); },
    },
    hide(hidden) { visible = !hidden; for (const notify of visibility) notify(); },
    reduce(reduced) { allowed = !reduced; for (const notify of motionListeners) notify(); },
    intersect(visible) {
      for (const { callback, target } of observers) callback([{ isIntersecting: visible, target }]);
    },
    advance(ms) {
      time += ms;
      for (const [id, callback] of [...callbacks]) if (callbacks.delete(id)) callback(time);
    },
    resources() {
      return { frames: callbacks.size, observers: observers.size, visibility: visibility.size, motion: motionListeners.size };
    },
  };
}

const lifecycle = {};
for (const [name, clock] of Object.entries({ gate: createPlaybackGate, local: createLocalClock })) {
  const browser = fakeBrowser();
  const frames = [];
  const trace = lifecycle[name] = [];
  const options = { scene: checkout, sentinel: {}, motion: browser.motion, paint: frame => frames.push(frame), loop: true };
  let player = createPlayer(clock, options);
  function expect(action, sceneTime, clockTime, raf, attached = 1) {
    assert.deepEqual(frames.at(-1), at(checkout, sceneTime), action);
    assert.equal(player.elapsed, clockTime, action);
    const resources = browser.resources();
    assert.deepEqual(resources, { frames: raf, observers: attached, visibility: attached, motion: attached }, action);
    trace.push({ action, sceneTime, clockTime, paintCount: frames.length, resources });
  }
  expect('nonzero poster on unstarted clock', 3900, 0, 0);
  browser.intersect(true);
  player.play();
  expect('first play starts at zero', 0, 0, 1);
  player.seek(6400);
  expect('direct seek to reverse departure', 6400, 6400, 0);
  player.play();
  const advance = steps => { for (let i = 0; i < steps; i++) browser.advance(50); };
  advance(6);
  expect('reverse in flight', 6650, 6650, 1);
  browser.hide(true);
  browser.advance(4000);
  expect('hidden freezes reply', 6650, 6650, 0);
  player.pause();
  browser.hide(false);
  expect('manual pause survives visible tab', 6650, 6650, 0);
  player.play();
  advance(3);
  expect('returns without hidden time', 6750, 6750, 1);
  player.redraw();
  expect('resize redraw preserves logical time and distance', 6750, 6750, 1);
  browser.intersect(false);
  browser.advance(4000);
  expect('offscreen freezes reply', 6750, 6750, 0);
  browser.intersect(true);
  advance(2);
  expect('offscreen time is excluded on resume', 6800, 6800, 1);
  browser.reduce(true);
  expect('reduced motion settles and pauses reply', 7100, 7100, 0);
  browser.reduce(false);
  expect('restoring motion leaves explicit pause', 7100, 7100, 0);
  player.select('waiting');
  expect('selection seeks atomically', 3900, 3900, 0);
  player.seek(NaN);
  expect('invalid seek leaves the selected result', 3900, 3900, 0);
  player.seek(9550);
  player.play();
  advance(63);
  expect('eligible loop restarts at the hold boundary', 0, 0, 1);
  player.seek(9550);
  player.play();
  advance(4);
  expect('loop hold clamps story time', 9600, 9700, 1);
  browser.hide(true);
  browser.advance(5000);
  expect('hidden hold cannot time out or restart', 9600, 9700, 0);
  browser.hide(false);
  expect('visible hold resumes toward its own completion', 9600, 9700, 1);
  player.destroy();
  const paints = frames.length;
  browser.advance(10000);
  browser.reduce(true);
  browser.intersect(true);
  player.seek(0);
  player.play();
  assert.equal(frames.length, paints);
  expect('destroy during hold prevents stale patches and restart', 9600, 9700, 0, 0);
  player = createPlayer(clock, options);
  browser.intersect(true);
  expect('remount shows poster without old intent', 3900, 0, 0);
  browser.reduce(false);
  player.select('saved');
  player.play();
  advance(3);
  expect('selection before first play takes precedence over zero', 7200, 7200, 1);
  player.destroy();

  // Raw public clock: contrast resumed baseline, a visible long frame, and retained handles.
  const directFrames = [];
  const raw = clock({}, { duration: 1000, motion: browser.motion, autoStart: false,
    reducedPolicy: 'hold', onFrame: t => directFrames.push(t) });
  raw.seek(200);
  browser.intersect(true);
  raw.play();
  browser.advance(16);
  browser.advance(250);
  const afterStall = name === 'gate' ? 300 : 450;
  assert.equal(raw.getState().elapsed, afterStall);
  raw.destroy();
  raw.seek(42);
  assert.deepEqual(directFrames, name === 'gate' ? [200, 300, 42] : [200, 450]);
  trace.push({ action: 'raw clock visible stall and post-destroy seek', afterStall, directFrames,
    resources: browser.resources() });
}
record('lifecycle', lifecycle);
console.log('Passed independent scenario oracles,', Object.values(seekTraces).flat().length,
  'shuffled full-result seek comparisons and both lifecycle traces.');
