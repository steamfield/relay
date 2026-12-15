# RFC 004 playback and payload costs

[RFC 004](../../RFCs/004-time.md) · Research owner: Codex · December 14, 2026

Decision to test: can the local public playback gate own the clock for Relay with a thin adapter, or does Relay need a local controller? Compare full boundary snapshots with timed writes and step checkpoints.

Stop after the two encodings agree on the full result at shuffled arrival boundaries and the independent scenario assertions, the two controllers pass the specified lifecycle checks or show a reproducible defect, the boundary negative control fails and is restored, and ten full two-player Chromium runs per controller provide distributions. Treat the frame budget as provisional until the same test uses real geometry on a reference laptop.

## Decision

Reuse the framework-free `createPlaybackGate` subpath behind the Relay player. Its public `seek` and `onFrame` carry explicit elapsed time, and the gate can suspend and dispose of its clock without a second scheduler. Use a manually started clock with `reducedPolicy: 'hold'`, zero leave grace and an observed caption sentinel. Let the player own the unstarted poster, step-selection intent, reduced-motion settlement and the loop hold. Extend the same gate duration for the hold, clamp story time at the end, and replay only on eligible completion. Guard all commands on a destroyed player.

**Use a step-entry checkpoint plus ordered phase writes for 009.** The initial recommendation favored full snapshots on checkout and rr. The [scale retest](#scale-retest) reversed that result. Keep snapshots as a test oracle and expose one pure sampler. A direct seek reads one checkpoint and at most four phases. No earlier step needs to run.

The clock emits elapsed story time. The spike sampler used fixed distances. Production should return fractional progress on the resolved edge. The player maps that fraction through the active layout’s distance table so a longer replacement path can have a different absolute distance. The player owns intent and the renderer patches status text, route cues and packets.

## Inputs and reproduction

This directory has no Git metadata. These SHA-256 digests pin the source used for the hand-encoded fixture and contract. The local UI checkout was clean at commit `ceb220cbb72000493c19d77fd3ddb30dc60e967a`. [The gate resolver](../../experiments/004/gate-source.mjs) verifies the hashes of the public source entry, implementation and two runtime dependencies before each use. The spike bundles that source directly through its public entry. It uses a media-query motion source shared by both candidates.

| Input | SHA-256 |
| --- | --- |
| [RFC 004](../../RFCs/004-time.md) | `3010acf17815b3ab7558f97938f7f7d5d1464ea93e0d636dc305dcaac9451ee2` |
| [Research protocol](../../RFCs/README.md) | `1401d5f61c5782d5c63a16011e62b2d008cca4bfaf75ecea7201eef5098daed9` |
| [Scenarios](../../Scenarios.md) | `3913ddafbb100e474af714008a6cd83180fdba64fa09d114f550b3c1d002c8f9` |
| [Language](../../Language.md) | `2871374af86314c0a6139e62644f405c1f1542fc7c897ac348e995154158395f` |
| [Architecture](../../Architecture.md) | `121ab836eece65037843153aeceeaebc26235c6859596121dcc5a61ca1c30c8f` |

[Fixtures](../../experiments/004/fixtures.mjs) transcribe Language’s checkout and Scenarios A’s rr timeline with synthetic fixed route lengths. They preserve phase timing, state, owners, captions, directions, labels and tones. The browser uses simple line segments, status text and three reusable circles per diagram. Groups, real layout, labels measured by the renderer, compiled data, and production payload validation are outside these samples.

Run with Node 24.21.0 from the project root. Use `RFC004_GATE_ROOT` if the pinned steamfield-ui repository is elsewhere. Playwright 1.58.2 and esbuild 0.27.3 are pinned in the [lockfile](../../experiments/004/package-lock.json). The browser and dependencies install under the experiment’s ignored `node_modules`.

```sh
cd experiments/004
npm ci --cache ./node_modules/.npm-cache
export PLAYWRIGHT_BROWSERS_PATH="$PWD/node_modules/.browsers"
./node_modules/.bin/playwright install chromium --only-shell
npm test
npm run measure
npm run summarize
```

## Correctness

[Direct seek traces](seek-traces.json) cover 61 shuffled requests across both stories. Every seek compares the full decoded frame. Independent checks verify checkout’s API remains running at 3899 ms, the store runs and the API waits at 3900 ms, and the reply reverses along the same route. At rr 350 ms three packets are halfway along their distinct routes. At 3200 ms the Linux task is done with its lock held, and at 7700 ms it is released. At 14800 ms Agent 2 keeps m4-mini and Agent 3’s second probe departs. At 15500 ms the failure and success are ordered and m1-linux belongs to Agent 3. The [negative control](negative-control.txt) changed inclusive arrival to exclusive arrival in the sampler. The 3900 ms assertion failed with stale API and store facts. The original sampler was restored byte-for-byte and the suite passed.

[Fake monotonic lifecycle traces](lifecycle.json) show one visibility observer and at most one pending callback per attached player. The nonzero poster leaves the clock unstarted. Manual pause survives hiding and showing. Hiding and leaving the viewport exclude elapsed time. Resizing preserves the in-flight snapshot. Reduced motion in a reply settles the active step, and restoring motion leaves it paused. A visible loop restarts after the hold. A hidden loop freezes, and destruction during the hold removes every monitored resource and prevents restart or patches. A remount starts at its own poster. The [Chromium lifecycle run](browser-lifecycle.json) also checks keyboard selection and retained focus, a real viewport resize during a reply, live media change, native intersection events and restoring the static caption and SVG on teardown. Hidden-tab visibility and loop teardown were exercised with the deterministic fake.

## Scale retest

Run `node scale.mjs` in [experiments/004](../../experiments/004/scale.mjs) with Node 24.21.0. The generator builds a 24-node chain with 40 steps of four sending phases, each changing either one or four states. The [003 scanner](../../experiments/003/scanner.mjs) also accepted both generated sources. The test encodes hand-built equivalents using synthetic route lengths and round-trips each representation through JSON. It checks complete frames 1 ms before, at and 1 ms after every arrival. All 960 comparisons passed. Omitting the first write with `DROP_WRITE=1` caused the expected mismatch at 700 ms. Restoring it reproduced the [results](scale.jsonl).

| Writes per phase | Source bytes | Full snapshots, raw / gzip / Brotli | Step checkpoints and writes, raw / gzip / Brotli |
| --- | --- | --- | --- |
| 1 | 11,209 | 335,975 / 7,504 / 3,787 | 97,030 / 5,070 / 2,912 |
| 4 | 29,893 | 340,139 / 9,729 / 4,834 | 118,925 / 8,088 / 4,746 |

The raw reduction matters for local parsing even when compression closes the gap. In the two small stories checkpoints cost 7 and 99 extra gzip bytes. Use one format across story sizes. Check real geometry, decoded memory, validation time and update cost in 009. Reopen if complete scenes change the size ranking materially or the bounded read misses the frame budget.

## Costs

All sizes are bytes. Code is independently bundled and minified for ES2022, and figure data is measured as compact JSON. The [bundle composition and size data](sizes.json) list the gate, its internal motion and error helpers, and the shared sampler, adapter and SVG patcher. Neither bundle includes React, a compiler, a layout engine or the terminal sequencer.

| Artifact | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Gate enhancement | 7,629 | 3,436 | 3,092 |
| Local enhancement | 4,257 | 2,023 | 1,805 |
| Synthetic CSS | 366 | 243 | 179 |
| Checkout [snapshots](checkout-snapshots.json) | 1,817 | 451 | 363 |
| Checkout [writes](checkout-writes.json) | 1,506 | 458 | 366 |
| rr [snapshots](rr-snapshots.json) | 8,441 | 987 | 788 |
| rr [writes](rr-writes.json) | 6,141 | 1,086 | 874 |

Both enhancement paths are below 35 KiB gzip. Writes save 17% and 27% raw on checkout and rr respectively. Snapshots save 2% and 9% gzip on those same inputs. The repeated state fields compress well enough here to reverse the raw-size ranking. The step boundaries and transfer metadata are identical across encodings, and a step checkpoint is present in both.

The [seek microbenchmark](seek-cost.json) measures the decoded sampler in Node, after warm-up, using 30 batches of 10,000 deterministic, nonconsecutive seeks per encoding and story. Batch-average p95 for checkout was 0.054 µs per seek for snapshots and 0.087 µs for writes. On rr it was 0.060 µs for snapshots and 0.266 µs for writes. These timings exclude JSON parsing, DOM writes and geometry, and summarize batch averages rather than individual seek latency.

### Browser frame cost

Two copies of the 20.5-second rr story ran together from time zero in each of ten complete runs per controller. Each pair alternated controller order. Chromium Headless Shell 145.0.7632.6 ran with a 1120 × 720 CSS viewport on an Apple M3 Max Mac (16 logical CPUs, 64 GiB, macOS 27.2.1). A preliminary run showed native callbacks near 120 Hz. The recorded series uses native frame timestamps and selects updates at a 60 Hz target for both controllers. Frame gaps are measured independently of callback duration.

The callback timer sums both players’ clock, sample and synthetic DOM-write costs for each update frame. CDP records script, layout and style time across each run and two 100 ms cleanup checks. These counters and frame gaps do not isolate GPU paint or measure actual Relay geometry. Runs used one local headless browser and one page at a time. Other machine activity was not controlled, and no CPU throttling or deliberate concurrent workload was applied. Raw samples include per-run load averages. The synthetic measurements are a screening result for the 8 ms p95 budget. The real rendering target remains open.

The [browser summary](browser-summary.json) and [raw runs](browser-runs.json) include all 20 completed runs. Both players updated on every recorded callback frame. No live callback fired after completion or after subsequent teardown in any run.

| Controller | Update frames | Update p50 / p95 / p99 / max (ms) | Frame-gap p50 / p95 (ms) | Median CDP script / layout / style per run (ms) |
| --- | ---: | --- | --- | --- |
| Gate | 11,340 | 0.10 / 0.20 / 0.30 / 0.50 | 16.7 / 25.3 | 149.0 / 14.3 / 19.2 |
| Local | 11,541 | <0.10 / 0.20 / 0.20 / 0.40 | 16.7 / 25.2 | 104.7 / 10.9 / 14.7 |

Both had 0.20 ms pooled p95 synthetic update time against the 8 ms budget. The 25 ms p95 gaps show the run did not maintain a fixed 60 Hz cadence. The 1-minute load average ranged from 3.5 to 10.3 across the series.

### Contradictions and limits

- The gate keeps only 100 ms of a 250 ms visible frame gap. The local clock advances the full 250 ms. Both restarted from a fresh frame baseline after suspension. Reopen clock choice if the integrated reader requires true visible wall time after a stall.
- A retained raw gate handle can still call `onFrame` via `seek` after `destroy`. The harness reproduced this without leaking observers or scheduled work. Only the guarded Relay adapter should escape the mount boundary.
- Use the actual compiler’s scene, widths and prepared routes in [009](../../RFCs/009-proof.md). Retest rendering and transfer distances at breakpoints, native background-tab and host lifecycle, and layout and paint on a reference laptop. Exercise production-size payloads and the reader’s actual control, fallback, print, and alternate browser paths as 015 and 017 establish their contracts.
