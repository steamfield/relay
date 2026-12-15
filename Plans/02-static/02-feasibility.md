# 02 · Prove Switchboard can be generated from Markdown

**15 December 2026.** The owner requested Phase 2. The [generated proof](../../proof/009/README.md) and [study presentation](../../evidence/008/study/README.md) are ready for QA. See the [evidence and gaps](../../evidence/009/README.md) before closing any remaining checks.

**First stop · [Working proof of concept](../Proof-of-concept.md).** Execute POC-1 through POC-4 in the [tracker](../../README.md#working-proof-of-concept). Demonstrate the complete author-to-reader journey before taking on the remaining work below. Record the product decision. A pass here does not close Plan 02.

**Full feasibility after a proceed decision.** The [research tracker](../../README.md#research-and-integrated-proof) links the independent experiments. [008](../../RFCs/008-readers.md) collects all formative participant evidence, including the authoring and navigation tasks. [009](../../RFCs/009-proof.md) combines the technical results. [010](../../RFCs/010-foundation.md) closes the decision record before production modules begin. Use [01](../01-design/01-claude-mocks.md) as the handoff. The larger layout test is a generated [23-part platform and both interiors](../../Examples/platform.md) alongside the [composed target](../../mocks/screenshots/languages/platform-switchboard-1120.png). Keep prototypes separate from production code. The existing mock renderer supplies comparison images only.

## 02.1 · Compare layout engines on identical content

- [x] Parse the fixture into one measured graph per fence. Use all 23 root nodes, 25 directed edges, two groups, subtitles, roles, explicit thick links, replication and retry. Confirm the two interiors contain six and four internal parts. Preserve neighbor connections and distinction between the Orders service and store. Do not import positions from the mock.
- [x] Compare [ELK Layered and Dagre](../../evidence/001/README.md) with the same provisional boxes. Use ELK for 009. Raw platform crossings were already zero. Heading clearance, peer order, stable routes and compact packing remain open.
- [ ] Rerun the [failed layouts](../../RFCs/009-proof.md#layout-cases-to-repeat) with actual type metrics, port constraints, label boxes, source order and width budget. Pin versions and settings. Capture raw engine output and output after Relay adjustments. Keep the same input across candidates even where the earlier mock used different labels.
- [ ] Measure the declared direction first. Reduce crossings within and between groups. Split a rank before any name breaks to fit. Then prefer placing a store near its single writer and a source near what it feeds. Keep shared stores accessible from every parent. Reproduce the nine-part row that previously broke three names. Retry with long and translated labels.
- [ ] Route around group titles, unrelated nodes and labels. Share trunks only for compatible same-direction paths with a common endpoint and clear branch terminals. Split before labels, direction changes and distinct outcomes. Keep separate paths for individually animated transfers, replies, ownership and retries. Check that the Payments edge clears the Services outline.
- [ ] At 1120, 720, 360 and 320 CSS px record actual text bounds, overflows, crossings, bends, path lengths, diagram size, solve time and compressed dependency cost. Count genuine crossings separately from intentional joins. Repeat builds, reorder declarations, rename a service, add a peer and run an unfamiliar graph. Record changes in alignment and route stability.

## 02.2 · Prove the compact and plain defaults

- [ ] Generate [Orders](../../mocks/screenshots/languages/inside-orders-switchboard-360.png) and [Payment client](../../mocks/screenshots/languages/inside-payment-client-switchboard-360.png) in a 360 px viewport with the [measured 328 px article slot](../../evidence/phone/README.md). At 320 px repeat with 288 px. Record SVG transforms and actual visible text sizes. Fit both without horizontal scrolling. Test two columns with the main path on one side and outside neighbors at the edges. Stack when text requires it. The dense root can use an accessible scroll region only after reflow is exhausted. Provide the outline without panning.
- [ ] Check rr, Foreman, billing and [general examples](../../mocks/09-system-design.html). On the first phone viewport show the waiting parties, owner and relevant continuing work. Verify no blocked label obscures a port or icon. Switching to the full map must preserve the same instant.
- [ ] Run checkout, billing and the platform with annotations and thick links removed. Reorder equal branches, lengthen a failure path and add a disconnected entry. Only an unambiguous chain gets automatic emphasis. Verify static `==>` and a story with the same edge before, during and after a hold.
- [ ] Review both themes and grayscale with a designer. Compare the platform, rr and Foreman against their strongest references at actual size. Keep one set of rules. Reject hard-coded placement, clipped names, text below the design floor or lost relationships. Record unresolved misses with a before/after capture.

## 02.3 · Validate navigation and comprehension

- [x] Test [Shop navigation](../../evidence/007/README.md) with a simulated clock and placeholder geometry. Back returns to the interrupted parent at 350 ms. With reduced motion it returns to the settled outcome.
- [ ] Repeat with the real reader and editor grouping, rendered titles and clock. Verify the first screen, focus return and spoken path in each outline mode.
- [ ] Qualify the 18 presentation cases, then run the [formative study](../../experiments/008/protocol.md) and [early author tasks](../../specs/2026-12-14-nested-diagrams.md). Test whether people understand separate timelines and can return unaided. Revise the interaction on failure. Keep release participants fresh. Mark unavailable evidence pending.

## 02.4 · Verify integration and cost

- [x] Select **Relay: Open Side Preview** for [06c](../03-motion/apps/06c-vscode.md). The [VS Code experiment](../../evidence/006/README.md) lost native ownership of all three mixed-document fences with a competing extension. The isolated reader panel preserved the Shop group. Repeat with real grouped output in 010.
- [ ] Compare server and browser Markdown parsing on CRLF, quoted and nested fences, and literal Markdown examples. Confirm the same source ranges and test disposal when changing documents. Measure compiler startup separately from the precompiled player.
- [x] Compare the [bounded scanner and Mermaid 11.16.1 and 12.4.1](../../evidence/003/README.md) on both versions of 15 flowcharts. Record graph fields, errors and initial costs. Recheck the [ID restrictions](../../Language.md#supported-graph-language) on both releases.
- [ ] Measure actual compiler bundle cost in 009. Installed package size and source length only describe the local experiment.
- [x] Match the [Foreman timeline](../../evidence/008/README.md) in Cinegram and regenerate the plain checkout, rr, Foreman and billing comparisons. The first two Cinegram drafts are ineligible for timed trials.
- [ ] Complete the [Cinegram and Beautiful Mermaid comparison](../../Quality-bar.md) and use the evidence to decide what to reuse. Record how the existing tools handle renaming a worker, narrow articles and embedding. If reuse meets the quality bar, adjust the architecture before committing to an independent renderer.
- [ ] Before accepting the production compiler contract in 010, have three Mermaid users edit a paper example. Ask them to label a refusal, write a two-hop reply under one caption and distinguish an owner from a running task. Compare the comment form with the same commands stripped of prefixes. Check what they expect to survive in another Markdown viewer. If two stumble on the same task, revise that rule and retest. Keep one public format until the evidence warrants more.
- [x] Compare late, missing and embedded fonts in [two browser engines](../../evidence/002/README.md) and feed both measurements to [ELK](../../evidence/002/README.md#layout-retest). Start 009 with system metrics and a 1 px line allowance.
- [ ] Review the real boards and nested counts alongside the bundled option. Confirm visual quality, fallback coverage, wrapping and the effective type floor at real zoom. Check distribution permissions before choosing bundled fonts or icons.
- [x] Compare the [gate and local clock](../../evidence/004/README.md) on synthetic input. Choose guarded gate reuse and step checkpoints with timed writes for the proof.
- [ ] Repeat on a tall generated diagram with actual tab hiding and a changing visible area. Verify frame pacing and paint, including teardown during a loop hold. Measure the packaged browser import separately from the graph engine.

## Decision record and exit

Save a reproducible comparison with commands, versions, fixture sources, settings, measurements, visual review and reader findings. Name the chosen layout engine and which responsibilities stay with Relay. Explain tradeoffs in crossings, legibility, portability, stability and cost. Update [Architecture](../../Architecture.md) and record any justified token adjustments in [DESIGN](../../DESIGN.md).

**Exit.** Demonstrate the platform, both interiors and both reference posters using common rules and no per-example geometry. Verify the [quality floor](../../Quality-bar.md) at both widths, author edits, navigation recovery and editor path. A generated screenshot alone cannot establish reader success. Record outstanding evidence and repeat failed checks before moving to [03](03-source-and-story.md).
