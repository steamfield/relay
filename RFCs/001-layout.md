# RFC 001 · Compare layout and routing engines

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [006](006-editor.md), [007](007-navigation.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/001` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P0, P1, P5, P11](../Product.md#what-ships) |

A hand-composed platform still reads more clearly than the generated example. Determine which part of that difference a layered engine can close and which rules Relay must own. Start with ELK Layered via elkjs and compare a simpler layered candidate such as Dagre under the same constraints.

## Result

Take [ELK Layered 0.12.2](https://github.com/steamfield/relay/blob/research-archive/evidence/001/README.md) to the integrated proof. The experiments settled the engine comparison. The candidate still fails heading clearance, animated port separation and several narrow layouts. The [stacking probe](https://github.com/steamfield/relay/blob/research-archive/evidence/001/data/scorecard-stack.md) isolated a missing placement operation and tested it on four graphs. The [009 acceptance cases](009-proof.md#layout-cases-to-repeat) carry these failures forward.

## Experiment

- [x] Extract the three [platform graphs](../Examples/platform.md) with a pinned development parser or transcribe their topology into a local input file. Verify 23 root parts, 25 links, two groups and six emphasized links. Supply conservative rectangles from [Switchboard](../DESIGN.md). Label these sizes provisional. Use the same rectangles for both engines.
- [x] Capture raw placement, then add one rule at a time. Reduce crossings, split crowded ranks before aligning single-writer stores, bring Reporting near the replica and reserve space for arrowheads and group labels. Reproduce the nine-part row and measure its width. The original mock’s broken names were not reproduced. Keep the shared cache reachable from both services.
- [x] Compare independent routes with a shared trunk for compatible static fan-out. Check opposite directions and identify any merged animated traffic. The rr case failed and needs story data in 009. Trace replication, retry and the Payments edge with every terminal visible.
- [x] Test 320, 360, 720 and 1120 px, long translations, reversed declaration order, an added worker and an unfamiliar graph. Repeat with [rr and Foreman](../Scenarios.md). Use identical inputs and record all adapter adjustments.

## Decision

Reject any candidate requiring fixture coordinates, lost edges or text below 12 CSS px. Compare avoidable crossings, bends, solve time, dependency weight and correction code on the remaining candidates. Prefer the simpler engine if the diagrams pass equally well. If neither passes, identify the smallest missing placement or routing operation and retest it on two graphs.

**Exit evidence.** Save source hashes, exact options, measured rectangles, geometry, before/after images and a scorecard against the [target](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/languages/platform-switchboard-1120.png). Isolate failures caused by assumed text sizes for the integrated proof.

Record the decision and checks in `evidence/001/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
