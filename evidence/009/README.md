# RFC 009 · Integrated proof for owner QA

15 December 2026 · Astra · [Tracker](../../README.md#integrated-feasibility-preview) · [QA guide](../../proof/009/README.md) · [28-second walkthrough](walkthrough.mp4) · [Side-by-side comparisons](Comparison.md)

**Recommendation · retain the compiler, layout worker and independent reader boundaries for further testing.** The canonical diagrams render from editable Markdown. The strongest remaining concern is the amount of travel to follow a request on a narrow screen. Visual acceptance, reader evidence and the production decision are open.

## Phase 2.1 motion revision

[Recording](motion.mp4) · [QA steps](../../proof/009/README.md#phase-21-motion-checks) · [Regression tests](../../proof/009/test/motion.test.mjs)

The owner requested a camera move through the selected part. A trial that expanded a bordered interior over the map left the surrounding system almost stationary. The revised [transition](../../proof/009/public/zoom.mjs) pans and scales the entire parent, clears its label and reveals the child at the same point. The return runs the geometry in reverse. Siblings and unavailable anchors fade briefly. Reduced motion bypasses the transition. The [clock](../../proof/009/public/clock.mjs) now plays a selected step once, stops at the last arrival and finishes the response accent without spending reading time.

The local run passed 110 preview tests and 75 Phase 1 tests. The earlier panel treatment failed the whole-map scale checks at 1120 and 360 px. The old selection jumped straight to 8500 ms on Paid. Disabling pan restoration lost the saved position on Back. The restored implementation passed all three cases. A separate dark, touch-emulated 360 × 640 run in Chromium and WebKit preserved the Platform scroll offsets (215, 340) through Orders and Payment client and paused Paid at 8500 ms. WebKit originally centered an overflowing SVG vertically. Top alignment on scrollable maps corrected the initial offset. Physical touch and subjective motion quality still need review.

The original study modes and Phase 2 evidence below describe the earlier checkpoint. Only selection wording changed in the pinned language input. The Markdown examples remain unchanged. The owner decision and participant sessions are still open.

## Baseline and reproduction

Phase 1's motion revision was `bb64d2d347c03ac9bb887d529feed9945a037f3d`. Its two-fence example, fixed set of layouts and single player could not demonstrate a complete system tree, concurrent readers or persistent ownership. Phase 2 reuses the motion, sampling, metrics and test routines. The [source contract](../../proof/009/contract.mjs) is private. The handoff code is `cfa3ef1`, including the test dependency isolation after `0b3ca4e`. The local tag includes the reports.

All 14 [input digests](../inputs.sha256) matched. With Node 24 and Playwright Chromium installed, run this from the root.

```sh
shasum -a 256 -c evidence/inputs.sha256 && (cd proof/009 && npm ci && npm run verify)
```

A fresh archive with only the integrated proof dependencies passed **102 tests**, reproduced the [92 layout records](matrix.json) and [88 browser observations](bounds.json) byte for byte. The Phase 1 suite passed 75 tests separately. The study passed [18 presentation checks](../008/study/README.md). No sessions ran.

The [layout runner](../../proof/009/audit/matrix.mjs) records the document revision and root offset, view, original source span, transformed graph digest, slot, solve count, geometry digest and scores. Variants derive from their named source. The same revision pins ELK 0.12.2, measurement tables and rendering rules. The [browser runner](../../proof/009/audit/captures.mjs) measured 68 light, ten dark and ten grayscale cases in Chromium 153. It saves first screens at 1120 and 360 px and full figure captures for the light examples. [Reproduce the landing pages](references/README.md#reproduce) using the pinned local builds. Run `node audit/walkthrough.mjs` in the proof with Playwright's video support and ffmpeg to record another real-time navigation and playback run.

## Width scorecard

Viewport widths include 16 px margins on each side. Cells give drawing height in CSS pixels. The annotated platform needs 682 px of width on both phones. The browser reserved a scrollable frame there. The other listed examples fit the slot horizontally. Each browser observation kept unit scale, text at least 12 px and no document overflow or text outside the measured rectangular plate bounds.

| Generated case | 1120 / 1088 | 720 / 688 | 360 / 328 | 320 / 288 | Review |
| --- | ---: | ---: | ---: | ---: | --- |
| Platform | 1100 | 2145 | 2145, scroll | 2145, scroll | No crossings. Compare the first visible route, group hierarchy and pan cost. |
| Orders | 681 | 681 | 1127 | 1251 | Six internal parts. Judge distance to both writers. |
| Payment client | 551 | 551 | 627 | 634 | Four internal parts. Check return path and neighbors. |
| Shop | 136 | 540 | 580 | 580 | Timeout offers direct entry on phones. |
| rr | 542 | 554 | 864 | 918 | Five crossings on larger slots, three on smaller ones. Check agent order and individual lock paths. |
| Foreman | 386 | 426 | 764 | 764 | Check peers during a held question. |
| Billing | 1100 | 1100 | 1090 | 1142 | Latest refusal visible. Earlier deliveries can require scrolling in the phone controls. |
| Plain checkout | 83 | 83 | 287 | 287 | Subtle visual distinction on a short chain. |
| Plain billing | 863 | 863 | 775 | 809 | Check branch labels and join. |
| Ticket kiosk | 170 | 359 | 373 | 404 | Unfamiliar graph for independent tracing. |

- **Originals.** At 360 px rr uses 327 more vertical pixels than its original. The smallest label increases from 7.55 to 13 px. Foreman saves 166 px and increases the minimum from 10.33 to 13 px, with less command detail. The [paired posters and events](references/README.md) show timing and content differences.
- **Variation.** The reversed, translated and added-worker platform variants still need local scrolling at 688 px. The extra worker adds a crossing there. The unannotated platform also has one crossing below the largest width and scrolls on phones. All 92 repeat solves matched. No missing edges, detached endpoints under the shape-aware check, node overlaps or routes through unrelated nodes or headings were found. The original 001 scorer uses rectangles and flags some Billing diamond terminals. [The second check](../../proof/009/audit/score.mjs) tests the sloping outline directly. Raw warnings remain in the matrix.
- **Type.** With dependencies installed in [experiment 002](../../experiments/002), run `node audit/type.mjs` from the proof. All [18 comparisons](type.json) kept the same lines and in-bounds rectangles at system, missing and late Atkinson states, including the long mixed-script edit. [Atkinson](screens/rr-atkinson-360.png) and [system](screens/rr-light-360-figure.png) use identical geometry. A forced 80 px text defect failed the bounds assertion. This checks selected strings and fallback on one Mac. Glyph coverage, optical quality and all device fonts remain unproven.
- **Behavior.** [Source tests](../../proof/009/test/source.test.mjs) exercise both Markdown hosts, scopes, damaged children, strict failures, exact token edits and stale ranges. [Explorer tests](../../proof/009/test/explorer.test.mjs) cover independent histories, 350 ms interruption and one arrival at 700 ms, sibling and ancestor travel, reflow and motion changes. [Review regressions](../../proof/009/test/review.test.mjs) cover ownership, labels, status, contrast, diagnostics and announcements. The latest three failed before correction on a short active diamond, a lock surviving release and a white gateway on hover.
- **Cost.** The [performance report](perf/README.md) records 1,047 matching seek comparisons and ten complete two-player runs. Frame gaps reached 16.8 ms in the recorded sample. The layout worker costs 470,933 bytes gzip. Its worst main-thread gap was 16.8 ms versus 66.7 ms for direct layout in the measured cases. These are development measurements.

## Recommended boundaries

| Responsibility | Proposed agreement | Reconsider if |
| --- | --- | --- |
| Source and diagnostics | Each Markdown host selects blocks, then a shared scanner resolves ordered views with original UTF-16 spans. Use revision, root offset and view path together. A failed child isolates its subtree. | Real editor token maps drift or author testing finds repeated silent ID merges. |
| Story | Compile deliveries into step checkpoints and ordered writes. Sample time without DOM access. Keep ownership independent of work state. | Snapshots beat the scale results or sampled facts differ at a delivery. |
| Measurement and layout | Size complete states once with the system envelope. Feed measured ports, headings and groups to ELK in a worker. Return immutable width variants. | Crossings or travel fail trace tasks, or a lighter engine reproduces the same routes and headings. |
| Drawing | Project boxes and route lengths into SVG once. Update facts and packets from a sample. Keep delivery text available for long replies. | Inline labels cause repeated ambiguity or measured frame costs fail on devices. |
| Navigation and clock | Keep one history per mounted root and one checkpoint per view. Back retraces visits. Ancestors truncate the path. Only the playing view advances. | Readers mistake a child visit for parent progress or lose their place. |
| Host | Keep editable drafts and stale request rejection in the authoring shell. A prepared reader needs neither compiler nor layout dependencies. | The packaged host needs another isolation boundary or cannot serve the prepared variants. |

## Still open before 010

1. Owner quality review against rr, Foreman and the selected mocks. Trace the unfamiliar diagram with a designer and engineer. Decide if the plain graphs, phone interiors and crossing treatment meet the design floor.
2. Complete the [008 human work](../../RFCs/008-readers.md) with at least three reader sessions, three authors, five navigation readers and the spoken-location check. Study illustrations isolate presentation mode and cannot validate generated geometry.
3. Check real tab hiding, touch devices, browser zoom, keyboard and screen-reader behavior in actual hosts. Headless Chromium stayed visible on tab switching. Only synthetic hiding was verified. Repeat font and motion checks across platforms and measure the packaged playback gate.
4. Finish the raw engine versus adjusted candidate comparison, narrower solver costs, printed and editor-host fidelity, route stability and the remaining [Plan 02 checks](../../Plans/02-static/02-feasibility.md). Resolve repeated failures in shared rules before approving production work. No prototype dependency is accepted by this handoff alone.
