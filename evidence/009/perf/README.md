# Performance checks for the integrated proof

Run from `proof/009` after `npm ci` with Node 24 and the Playwright Chromium binary installed. Each command replaces its JSON report in this directory. The ten full playback runs take about 100 seconds.

```sh
node --expose-gc bench/scenes.mjs
node bench/layout.mjs
node bench/lifecycle.mjs
node bench/playback.mjs
```

## Two visible players

[Playback results](playback.json) cover ten consecutive full runs of the real Two shops example at 1120 × 1800 in headless Chromium on an M3 Max. Both root drawings fit. Each run checked both physical packet routes in each diagram, both terminal states, the final cursor and Replay. The system was shared. One-minute load averages covered 2.5–3.5 on 16 cores. Treat these as development measurements.

| Measure | Range of run p95, ms |
| --- | ---: |
| Browser frame timestamp gap | 16.7–16.8 |
| Animation callbacks including the observer | 0.878–1.311 |
| Style tree update | 0.083–0.094 |
| Layout | 0.846–1.049 |
| Paint | 0.659–0.756 |

The longest frame gap was 16.8 ms. 0 gaps exceeded 25 ms. CDP Performance deltas for each ten-second run were 98.6–116.0 ms of script, 194.0–217.9 ms of style recalculation and 131.8–157.0 ms of layout. [The harness](../../../proof/009/bench/playback.mjs) groups main-thread trace intervals by the next observation mark and unions nested events of the same category. CDP duration deltas and trace durations measure different work and can overlap. Do not sum them. Browser timestamps cannot establish physical display smoothness, GPU cost or mobile performance.

## Worker choice

[Layout records](layout.json) compare the real served worker with the same bundled prepare function imported by the main page. Each trial computes all views at 1088 CSS px, starting with compiled records and excluding Markdown and SVG. A fresh page runs one cold layout and ten warm repetitions per path. Every repetition returned the same geometry. The worker remained warm for the repeated calls. The preview currently starts a fresh worker for each new render, so the cold column is especially relevant.

| Input | Worker cold ms | Direct cold ms | Worker warm median ms | Direct warm median ms | Worker / direct max main frame gap ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Shop | 143.1 | 151.1 | 18.8 | 50 | 16.8 / 50 |
| Foreman | 125.5 | 130.3 | 2.4 | 12.2 | 16.8 / 50 |
| Platform | 161.1 | 171.6 | 18.9 | 52.2 | 16.8 / 66.7 |

Keep the worker in the preview. The stronger evidence is the smaller foreground gap. Direct imports of the complete layout module took 100.2–101.6 ms. Cold measurements include loading the bundle. The direct bundle was supplied by a local route in the harness, the worker by the preview server. Import costs also reflect that delivery difference. Each view used one solve at this width. Per-view time includes measurement and projection. Isolated engine import, narrower retry costs and the worst individual ELK pass remain open.

## Playback representation

[Size and seek report](scenes.json) checks the real compiled writes against a separately expanded full snapshot at one millisecond before, exactly at and one millisecond after every phase arrival, in reverse order. All 1,047 comparisons matched. Set `NEGATIVE_CONTROL=1` before the scenes command to remove the first phase writes. That run failed at 701 ms and the clean run passed.

| Input | Checkpoints gzip bytes | Snapshots gzip bytes | Layouts gzip bytes |
| --- | ---: | ---: | ---: |
| Shop | 568 | 568 | 1,884 |
| rr | 1,050 | 952 | 1,357 |
| Foreman | 767 | 729 | 964 |
| Billing | 836 | 818 | 1,475 |
| Checkout | 438 | 444 | 456 |
| 24 nodes, 160 phases, one write | 4,645 | 6,977 | Unmeasured |
| 24 nodes, 160 phases, four writes | 7,461 | 9,218 | Unmeasured |

Timeline values cover root stories only. Layouts cover every view at 1088, 688, 328 and 288 px. The two scale documents use generated Markdown through the same compiler. Keep checkpoints for their lower scale costs. Small stories can favor snapshots after compression. Node heap deltas over batches of retained JSON copies estimate decoded costs and vary with garbage collection. The report times JSON parse separately from warm compilation. Neither measures a production validator.

The preview's bundled explorer was 8,863 gzip bytes, including controls at 2,866 bytes when bundled alone. The layout worker was 470,933 bytes gzip. The explorer import check rejects layout, ELK and source compiler imports. These measurements omit page chrome, CSS, scene payload and DOM memory. They use the proof's local clock. No published package claim follows.

## Lifecycle and outstanding tests

[Lifecycle results](lifecycle.json) show an interrupted Platform request followed by a complete Foreman render. A visible 250 ms stall advanced the active clock by 100 ms. Seek and Play after destroy left its checkpoint unchanged. Switching tabs in headless Chromium kept the original document visible. A synthetic hidden event paused it, which leaves a native background-tab test outstanding. No physical browser or screen-reader session ran.

Three additional in-memory negative controls were caught. Removing the packet attributes failed the dual playback check. Moving one direct-layout box by one pixel failed geometry parity. Permitting a late seek after clock disposal produced an extra paint at 6400 ms and failed the lifecycle check. No source files were changed for these controls.

These figures use the Phase 2 proof code at `0b3ca4e`. Repeat in isolation before setting budgets. Probe rapid repeated typing and worker cancellation under sustained load, multiple widths and devices, the published playback gate, long-diagram frame costs, and browser memory and payload validation separately.
