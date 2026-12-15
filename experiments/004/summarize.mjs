import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { sample } from './sample.mjs';

const dir = new URL('../../evidence/004/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name + '.json', dir)));
const record = (name, data) => writeFileSync(new URL(name + '.json', dir), JSON.stringify(data, null, 2) + '\n');
const percentile = (sorted, p) => sorted[Math.ceil(sorted.length * p) - 1];
function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { min: sorted[0], p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99), max: sorted.at(-1) };
}

const { machine, runs } = read('browser-runs');
const stats = {};
for (const controller of ['gate', 'local']) {
  const results = runs.filter(run => run.controller === controller);
  assert.equal(results.length, 10);
  stats[controller] = {
    runs: results.length,
    clockCallbackFrames: results.reduce((count, run) => count + run.updateMs.length, 0),
    bothClockCallbacks: results.flatMap(run => run.callbacksByFrame).filter(count => count === 2).length,
    updateMs: distribution(results.flatMap(run => run.updateMs)),
    perRunUpdateP95Ms: results.map(run => distribution(run.updateMs).p95),
    frameGapMs: distribution(results.flatMap(run => run.gaps)),
    frameGapsAbove25ms: results.flatMap(run => run.gaps).filter(gap => gap > 25).length,
    wallMs: distribution(results.map(run => run.ms)),
    cdpMs: Object.fromEntries(Object.keys(results[0].cdpMs).map(key => [
      key, distribution(results.map(run => run.cdpMs[key])),
    ])),
    oneMinuteLoadAverage: distribution(results.flatMap(run => [run.startLoad[0], run.endLoad[0]])),
  };
}
record('browser-summary', { machine, stats });

// Batched Node seek cost: use deterministic, nonconsecutive integer times and consume actual results.
// Each sample is timed over a batch to stay above timer resolution.
const seek = {};
for (const name of ['checkout', 'rr']) {
  const scenes = Object.fromEntries(['snapshots', 'writes'].map(format => [format, read(name + '-' + format)]));
  const batchSize = 10000;
  let seed = 4004;
  const times = Array.from({ length: batchSize }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % (scenes.writes.total + 1);
  });
  function batch(scene) {
    let digest = 0;
    const begin = performance.now();
    for (const t of times) {
      const frame = sample(scene, t);
      digest += frame.t + frame.outcomes.length + (frame.flights[0]?.distance ?? 0);
    }
    return { usPerSeek: (performance.now() - begin) * 1000 / batchSize, digest };
  }
  for (let i = 0; i < 5; i++) for (const scene of Object.values(scenes)) batch(scene);
  const samples = { snapshots: [], writes: [] };
  for (let i = 0; i < 30; i++) {
    const order = i % 2 ? ['snapshots', 'writes'] : ['writes', 'snapshots'];
    const results = order.map(format => {
      const result = batch(scenes[format]);
      samples[format].push(result.usPerSeek);
      return result.digest;
    });
    assert.equal(results[0], results[1]);
  }
  seek[name] = { batchSize, samples, microsecondsPerSeek: Object.fromEntries(
    Object.entries(samples).map(([format, values]) => [format, distribution(values)]),
  ) };
}
record('seek-cost', { node: process.version, seek });
