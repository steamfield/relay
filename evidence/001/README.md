# Evidence 001 · Layout and routing engines

RFC: [001 Compare layout and routing engines](../../RFCs/001-layout.md)
Responsible: research sub-agent for the RFC 001 owner (no human participants)
Date: 2026-12-14
State: spike complete for its timebox. Decision below is a recommendation for [009](../../RFCs/009-proof.md). Several RFC checks remain open (see "Not tested"). The tracker row was not edited by this spike.

## Decision

Use ELK Layered (elkjs 0.12.2) for 009, behind the measured-graph adapter, with Relay owning port assignment, group-heading placement, a width-budget loop and a row-stacking pass. Reject Dagre for Relay.

Neither engine passes every RFC check. On the platform at 1120 px ELK with five rules has 0 crossings, 0 overlapping routes, 0 routes through nodes and 2 remaining defects (one route through the "Background work" heading). Dagre's best rule set has 1 crossing, 2 route overlaps (a plain route riding the emphasized gateway-to-Orders route), 1 heading hit and 1 label on a route, and only reaches 1120 because Relay adds its own rank splitting and its own orthogonal router. Dagre also fails 1120 on the reversed and translated variants even with the width search, and flips 24 of 29 same-row pairs when declaration order is reversed (ELK: 7 of 27).

Dagre is far lighter: 17 KB gzip against 481 KB, and 4.6 to 10.9 ms warm against 22.6 ms. Per [Architecture](../../Architecture.md#pay-for-layout-once) layout runs at compile time and never in the player, so the weight lands on the compiler. This includes opening raw Markdown in Read, Playground and the editor. A precompiled site can omit it. The RFC rule "prefer the simpler engine if the diagrams pass equally well" does not apply because they do not pass equally: Dagre would need Relay to write and own an obstacle-aware orthogonal router with lanes, which ELK provides.

The phone widths are not solved by either engine. No layered arrangement of the 23-part platform root fits 360 or 320 px at 12 px text. The smallest missing operation is row stacking: pushing members of an over-wide visual row, including group members with no edges between them, into later layers. ELK's own layer bound cannot do this. A naive version using invisible ordering edges was retested on four graphs (table below): it makes the platform fit 720, the translated platform fit 1120, and the Orders interior and Foreman fit 360, but not the platform root or billing at 360.

## Inputs

| Source | sha256 |
| --- | --- |
| `Examples/platform.md` | `3289f8c85aca4716c7ef082a82e4837771ed3a92bf99d1ad68a51e221b012702` |
| `Scenarios.md` | `3913ddafbb100e474af714008a6cd83180fdba64fa09d114f550b3c1d002c8f9` |
| platform root fence (0) | `9a3d69ada9461792dbd6d4510d0f8155e3363c7f46739f743a58e7bd89ca0f7f` |
| Orders interior fence (1) | `8afb8650ed6c2b1e3b161502ae08454d9585930b444135c2b3b68f35c33b1ff0` |
| Payment client fence (2) | `14739c850ceb16e4ead693d2e72d3a3ac0ec690a6b208dc0ca16e2dde6ae419d` |
| rr (Scenarios A) | `51e23f44c3795c6594d66532eab9f0e59945813c1b2eb10e8b712f5becd52389` |
| Foreman (Scenarios B) | `f7ea4abe07ecea646449058efce803a637e997cf81d5d01be5855572081376d7` |
| billing (Scenarios C, the unfamiliar graph) | `8efdd932008e4aa9a4ab3dfea5e9b04bb4b5a1355df49691b532c4949d30e79c` |

The repository is not under version control, so file digests stand in for a revision. Fences were parsed with a spike-only development parser in `experiments/001/src/parse.mjs`; the test suite verifies 23 root parts, 25 links, two groups, six emphasized links, and 10 and 6 parts in the two interiors (six and four internal plus boundary neighbours).

Substituted inputs, to replace in 009 or 010:

- Rectangles are provisional. No font is loaded. Widths use 0.62 em for 15 px names, 0.56 em for 13 px subtitles and route labels, 0.58 em for 14 px group headings, 12 px padding, a 24 px glyph slot when a `kind` is set, 112 px minimum width, +10 px for a store cap, ×1.4/×1.6 for a decision diamond. Both engines receive identical boxes (`experiments/001/src/measure.mjs`).
- Variants are derived in code (`src/fixtures.mjs`): `reversed` reverses node, edge, group and member order; `addedWorker` adds an "Audit log" worker in Background work fed by `order.events`; `translated` replaces 21 names, both group headings and both route labels with longer German strings.
- Fit at a column width W is uniform scaling into W − 32 px; it passes when 13 px text stays at or above 12 px.

## Tools and device

Node v24.21.0, darwin-arm64, Apple M3 Max, macOS 27.2.1. Exact pins: `elkjs@0.12.2` (`lib/elk.bundled.js`), `@dagrejs/dagre@3.1.4` (`dist/dagre.esm.js`, graphlib inlined), `@resvg/resvg-js@2.6.2` (evidence images only). Lockfile sha256 `d51059969d87a55ae62d188ee85062d8899646ccfb71c8295b4f22ad99237dea`. ELK runs with `elk.randomSeed=1`.

```sh
cd experiments/001
npm ci
npm run reproduce   # ~26 s; rewrites evidence/001/img and evidence/001/data
```

Exact ELK and Dagre options per rule are in `src/engines/elk.mjs` and `src/engines/dagre.mjs`; each data file under `data/` records the rule set, rectangles, full geometry and every scored issue for that run.

## Scoring

`src/score.mjs` scores both engines from the same normalized geometry: lost edges and detached terminals (hard failures), crossings between routes not sharing an endpoint (joins within 40 px of a shared node are counted separately), collinear overlap of unrelated routes, route segments through unrelated nodes, through group headings or riding a group border, nodes on headings, label boxes on nodes or other routes, labels more than one 12 px lane from their own route, final segments shorter than 16 px (8 px arrowhead plus 8 px air), diagonal segments, bends, path length, size, the largest visual row, mean distance from single-writer stores to their writer, Reporting-to-replica distance, and fit at 1120/720/360/320. "Defects" sums the soft failures. The test suite includes a synthetic geometry with a known crossing, a route through a node and a missing edge.

Two scorer bugs were found by looking at images and fixed before the recorded run: border riding ignored the border's extent, and label distance from its own route was not measured.

## Rule ladder on the platform (cumulative)

Full table: [data/scorecard-ladder.md](data/scorecard-ladder.md). Selected columns:

| Run | Crossings | Overlaps | Through node | Through heading | Short terminals | Diagonal | Bends | Width × height | Max row | Store↔writer | Defects | 1120 / 720 / 360 / 320 (min text px) | Warm median ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ELK E0 raw | 0 | 0 | 0 | 2 | 5 | 0 | 40 | 1034 × 776 | 6 | 173 | 7 | ok 13 / 8.7 / 4.1 / 3.6 | 10.4 |
| ELK E1 crossing minimization | 0 | 0 | 0 | 2 | 5 | 0 | 40 | identical to E0 | 6 | 173 | 7 | same | 9.7 |
| ELK E2 split ranks (Coffman-Graham bound 4) | 0 | 0 | 0 | 2 | 4 | 0 | 40 | 1177 × 928 | 4 | 312 | 6 | ok 12 / 7.6 / 3.6 / 3.2 | 12.5 |
| ELK E3 network-simplex placement | 0 | 0 | 0 | 3 | 7 | 0 | 49 | 1016 × 888 | 5 | 173 | 10 | ok 13 / 8.8 / 4.2 / 3.7 | 25.8 |
| ELK E4 reserve space (lanes, arrowheads, group heading) | 0 | 0 | 0 | 3 | 0 | 0 | 49 | 1080 × 1208 | 5 | 210 | 3 | ok 13 / 8.3 / 3.9 / 3.5 | 26.8 |
| ELK E5 Relay port plan (trunks) | 0 | 0 | 0 | 3 | 0 | 0 | 50 | 1032 × 1191 | 6 | 178 | 3 | ok 13 / 8.7 / 4.1 / 3.6 | 23.3 |
| ELK E6 heading slot (final) | 0 | 0 | 0 | 2 | 0 | 0 | 50 | 1032 × 1191 | 6 | 178 | 2 | ok 13 / 8.7 / 4.1 / 3.6 | 22.6 |
| Dagre D0 raw | 1 | 0 | 0 | 4 | 0 | 28 | 53 | 1409 × 864 | 8 | 215 | 5 | 10 / 6.3 / 3 / 2.7 | 4.9 |
| Dagre D1 reserve space | 1 | 0 | 0 | 4 | 0 | 28 | 53 | 1276 × 912 | 8 | 212 | 5 | 11.1 / 7 / 3.3 / 2.9 | 4.7 |
| Dagre D2 heading spacer nodes | 7 | 0 | 0 | 0 | 0 | 31 | 52 | 2110 × 912 | 8 | 279 | 8 | 6.7 / 4.2 / 2 / 1.8 | 5.3 |
| Dagre D3 Relay orthogonal elbows | 8 | 14 | 1 | 0 | 0 | 0 | 42 | 2110 × 912 | 8 | 279 | 24 | 6.7 / 4.2 / 2 / 1.8 | 5.5 |
| Dagre D4 heading slot, spacer dropped | 0 | 4 | 0 | 1 | 0 | 0 | 44 | 1276 × 912 | 8 | 212 | 6 | 11.1 / 7 / 3.3 / 2.9 | 4.6 |
| Dagre D5 Relay rank splitting (final) | 1 | 2 | 0 | 1 | 0 | 0 | 44 | 995 × 1086 | 5 | 247 | 5 | ok 13 / 9 / 4.3 / 3.8 | 10.9 |

Single-rule alternatives tried and rejected: ELK `mergeEdges` (16 overlaps: merges dotted, labeled and emphasized routes indiscriminately), ELK MIN_WIDTH layering (path length 11178, fails 1120), ELK model-order (no defect change, wider), ELK final rules without the layer bound (1218 px, fails 1120 at 11.6 px), Dagre longest-path ranker, Dagre tight-tree ranker.

Observations from the ladder and images:

- ELK's raw output already has no crossings, so crossing minimization settings changed nothing (identical geometry). The work left after raw ELK is spacing, ports, headings and width, not crossings.
- The nine-part row reproduces with Dagre's longest-path ranker: Users, Sessions, Payments, Catalog store, Cache, Search index, Warehouse, Mail and Orders replica in one row, 2575 px wide, 5.5 px text at 1120, with 11 crossings and 11 routes through nodes ([image](img/platform-base-dagre-A-longest-path.png)). Raw Dagre has an eight-part row at 1409 px. Raw ELK's widest row is six. Splitting the rank before anything else (ELK E2) is what keeps the reserved-space version under 1120; without it the final ELK rules are 1218 px wide.
- Single-writer stores: network-simplex placement brings mean store-to-writer distance from 312 back to 173 px after the rank split. In the final ELK image Payments sits beside Orders, Orders and Catalog stores sit under their writers, and Reporting is 136 px from the replica.
- Shared Cache: both Catalog and Search routes arrive at Cache separately and cleanly in ELK (no issues on either edge). Opposite directions events→Notifier and the retry route have no overlap under ELK; Dagre's elbow router merges retry with the event fan-out.
- Traced routes in final ELK: Orders→Payments, replication and retry have no scored issues and visible terminals. events→Notifier passes through the "Background work" heading in every ELK run; the heading slot correction finds no free gap on that group's top edge.
- Payments route riding the Services border: not observed in any final run.
- ELK places route labels 2 px beside their routes, which scores clean, but "retry" sits between two parallel dotted routes and reads ambiguously in the image.

Images: [ELK raw](img/platform-base-elk-E0-raw.png) · [ELK final](img/platform-base-elk-E6-heading-slot.png) · [Dagre raw](img/platform-base-dagre-D0-raw.png) · [Dagre final](img/platform-base-dagre-D5-split-ranks.png) · [target](../../mocks/screenshots/languages/platform-switchboard-1120.png). Every ladder step and variant has an SVG and PNG in `img/`; red rings mark crossings, overlaps and routes through nodes, orange rings mark heading and border hits.

## Variants, other graphs and widths

Final rule sets on every fixture: [data/scorecard-variants.md](data/scorecard-variants.md). Width-budget search (authored direction then flipped, widest to narrowest bound, first arrangement that fits): [data/scorecard-width-budget.md](data/scorecard-width-budget.md).

| Fixture | ELK final 1120 / 720 / 360 / 320 | ELK defects | Dagre final 1120 / 720 / 360 / 320 | Dagre defects |
|---|---|---|---|---|
| platform reversed | 11.7 / 7.4 / 3.5 / 3.1; ok at 1120 with bound 1 | 2 | 11.4 / 7.2 / 3.4 / 3; no bound fits 1120 | 11 |
| platform added worker | 9 / 5.7 / 2.7 / 2.4; ok at 1120 with bound 2 | 1 | ok / 9 / 4.3 / 3.8 | 6 |
| platform translated | 9.3 / 5.9 / 2.8 / 2.5; no bound fits 1120 | 0 | 11.1 / 7 / 3.3 / 2.9; no bound fits 1120 | 4 |
| Orders interior | ok / ok / 8.2 / 7.2 | 0 | ok / ok / 9.1 / 7.9 | 0 |
| Payment client interior | ok / ok / 10.9 / 9.6 | 0 | ok / ok / 11.6 / 10.2 | 0 |
| rr (LR) | ok / ok / 11.8 / 10.4 | 1 crossing | ok / ok / ok 12.2 / 10.7 | 1 crossing |
| Foreman (LR) | ok / ok / 6.9 / 6.1 | 0 | ok / ok / ok at 360 flipped to TB with split 2 / 11.4 | 0 |
| billing (unfamiliar, decision node) | ok / ok / 9.5 / 8.3 | 0 | ok / ok / 11.1 / 9.7 | 2 routes through nodes |

rr shows two problems the counts understate ([image](img/rr-base-elk-final.png)). ELK orders the agents 2, 3, 1, 4 instead of the authored order, and the port plan gives Agent 1's three Lock sends one shared trunk. Those are individually animated transfers, which DESIGN requires to stay separate. The port plan only looks at static topology; it must read story sends before choosing trunks.

Text-size sensitivity ([data/scorecard-text-sensitivity.md](data/scorecard-text-sensitivity.md)): with advances reduced by 15 percent, Payment client, rr and (Dagre only) billing flip to passing at 360, so those results depend on real metrics from 002. The platform root, Orders interior and Foreman fail 360 under every text setting tried, and translated ELK fails 1120 even with names wrapped at 184 px (1309 px wide). Those are layout failures, not text-size failures.

### Missing operation retested: row stacking

`stack: R` lays out once, finds visual rows with more than R nodes, adds invisible ordering edges `row[i] → row[i+R]`, lays out again and drops the invisible edges ([data/scorecard-stack.md](data/scorecard-stack.md)).

| Fixture | Column | Rule | Width | Min text px | Fits | Crossings | Through heading | Defects |
|---|---|---|---|---|---|---|---|---|
| platform | 720 | stack 2 | 634 | 13 | yes | 2 | 3 | 5 |
| platform | 360 | stack 1 | 731 | 5.8 | no | 5 | 2 | 7 |
| platform translated | 1120 | stack 2 | 852 | 13 | yes | 7 | 1 | 8 |
| Orders interior | 360 | stack 1 | 300 | 13 | yes | 0 | 0 | 0 |
| Foreman | 360 | stack 1, TB | 282 | 13 | yes | 0 | 0 | 0 |
| billing | 360 | stack 1 | 374 | 11.4 | no | 0 | 0 | 0 |

The Orders interior at 360 comes out as a vertical main route with secondary parts beside it ([image](img/orders-base-elk-stack1-360.png)), matching the DESIGN suggestion. On the platform at 720 ([image](img/platform-base-elk-stack2-720.png)) stacking costs crossings and moves Payments to the bottom, far from Orders, because the naive rule pushes every other node by x position without regard to writers. The platform root at 360 stays 731 px wide: group boxes, long-edge lanes and staggered placement keep it wide ([image](img/platform-base-elk-stack1-360.png)).

## Determinism, time and weight

Every ladder step is deterministic within a process, and all 47 recorded geometries were byte-identical across two separate processes. Warm medians are 15 runs on the platform. Cold start (fresh process, import plus first platform layout, three runs, [data/cold-start.jsonl](data/cold-start.jsonl)): ELK 142 to 144 ms including 44 ms import; Dagre 27 ms. Size: `elk.bundled.js` 1,649,276 bytes, 481,319 gzip; `dagre.esm.js` 48,980 bytes, 17,083 gzip.

Relay correction code written for the spike (non-comment lines): ELK port plan 13, heading slot 20 (shared), ELK row stacking 22. Dagre heading spacer 12 (rejected), elbow router 20 (naive, produced 14 overlaps; a real router with lanes was not written), rank splitting 21, plus the shared heading slot.

## Checks and negative control

`npm test` runs six checks through the harness entry points: fixture counts, final ELK keeps every link with no crossings, overlaps or routes through nodes and fits 1120, determinism, Payments/replication/retry traceable, Dagre keeps every link, scorer self-test. Log: [data/test.log](data/test.log).

Negative control ([data/negative-control.log](data/negative-control.log)): `scripts/negative-control.sh` edits `src/engines/elk.mjs` so the adapter drops the Orders→Payments link (e11) from its output. Two tests fail, with `AssertionError: lost edges` and the traceability check. The script restores the file, confirms its sha256 matches the original (`4d1019435236db1e42c1a7ae85a44b6a12296860edcbc01e907d6003b5049ea3`), and the rerun passes 6 of 6.

## Heading sensitivity retest

Run `node src/heading-probe.mjs` in [experiments/001](../../experiments/001/README.md) using the saved geometry. The [results](headings.jsonl) isolate one measurement. At a provisional 130 px title width the edge from events to Notifier hits the Background work heading twice along one route. With a 124 px box the existing slot search finds clear space on the base, reversed and added-worker runs, without moving a node or a route. Even 126 px fails on the base and reversed runs. Disabling slot search with `SKIP_SLOT=1` reproduced the collision at 124 px. Restoring it cleared the checks.

These are sensitivity inputs. Never assign that width to the title. Use the actual text, ink and padding from 002. Try the measured slot first and reserve an obstacle before routing if that fails. Test longer headings regardless of the English result.

## Remaining gaps for 009

1. Row stacking is the smallest missing placement operation. It needs a writer-aware choice of which nodes move, so stores stay near writers and crossings do not rise, and it must stack group members inside their group.
2. Group headings need to be known to the router. A route can still enter a group through its heading when the top edge has no free gap. Candidate: reserve the heading span as a no-entry zone through ELK hierarchical ports or a dummy obstacle; untested.
3. The port plan must consume story data: individually animated sends, replies, ownership and retries get their own ports. Static topology alone produced a forbidden trunk on rr.
4. Authored order is not preserved (rr agents, reversed platform moves Reporting from 136 to 801 px from the replica and flips 7 of 27 row pairs). ELK model-order did not fix this on the platform; deterministic input sorting plus model order should be retested on rr.
5. The platform root at 360 and 320 px is static and needs an accessible scroll region with an outline after reflow is exhausted, as DESIGN already allows. No layered setting got below 731 px.
6. Route labels are placed beside routes but can be ambiguous between parallel routes; label scoring needs a nearest-route check.

## Not tested

Real font metrics, wrapping inside the measured box beyond the one sensitivity run, glyph slots and status rows from story states, edge label sizes from real text; any Switchboard renderer, browser text bounds, 200 percent zoom, dark theme, print or grayscale; story-driven layout (animated traffic, distinct outcomes, compact focus sets); callout reservation for transfer labels; route stability across steps; pixel or geometry comparison against the target (the target has no coordinates, so it is compared by eye only); the old mock's exact nine-part row and its three broken names (reproduced as a row width, not as broken text); a maintained Mermaid parser (RFC 003); ELK in a browser worker or its bundle cost inside the playground; long identifiers broken at grapheme boundaries; Dagre with a real obstacle-aware router. Scorecard rows for alternatives were run on the platform only.

## Affected consumers and reopening

009 should adopt ELK with the rules E0 to E6 plus the width-budget loop, and treat row stacking, heading reservation and story-aware ports as Relay-owned work to prove there. 013 inherits the measured-graph adapter and the scorer as its acceptance harness. 022 should budget about 480 KB gzip if the playground compiles in the browser. Reopen this decision if real metrics from 002 make Dagre's platform result fit 1120 with no overlaps, if an elkjs upgrade changes the recorded geometry, or if row stacking cannot be made writer-aware without new crossings.
