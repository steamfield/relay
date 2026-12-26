# RFC 009 · Generate Switchboard from Markdown

**Phase 2 handoff.** Review the [generated proof](https://github.com/steamfield/relay/blob/research-archive/proof/009/README.md), [measurements and remaining work](https://github.com/steamfield/relay/blob/research-archive/evidence/009/README.md) before deciding whether to adopt any of these contracts. Owner QA is pending.

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Integration spike · Rank 2

| Scheduling | Agreement |
| --- | --- |
| Requires | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [007](007-navigation.md) |
| Can run alongside | [006](006-editor.md), [008](008-readers.md) |
| Directly unblocks | [010](010-foundation.md) |
| Owns | `proof/009` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P0, P1, P2, P3, P4, P5, P11](../Product.md#what-ships) |

**Schedule.** Expand the [working proof of concept](../Plans/done/Proof-of-concept.md) after the owner chooses Proceed. Start from the reviewed build and record its digest, shortcomings and reusable checks. Carry forward its Foreman comparison and the two-fence Shop test. Add the full roots, all branches, rr, billing and the platform here. This RFC still needs its own evidence.

Combine the technical experiments in one disposable consumer. This is the first test of whether a Markdown author can obtain the chosen composition with no knowledge of the layout engine. Editor coexistence and the comparison study can finish alongside it.

## Before comparing output

Verify the [research inputs](https://github.com/steamfield/relay/blob/research-archive/evidence/inputs.sha256) with `shasum -a 256 -c evidence/inputs.sha256` from the project root. Record any intentional change and rerun affected comparisons. Keep one result per source digest, root block, view path, layout width, font version and renderer configuration. Save the original Markdown range beside the result. A hand transcription, simulated clock or hand-sized rectangle can serve as a control only.

Use the two documents that both declare `shop` as a test of isolation. An easy mistake is to merge their identically named Orders views. Compare these exact outputs before drawing anything.

| Document and path | Internal parts | Boundary IDs |
| --- | --- | --- |
| [Platform](../Examples/platform.md) · `shop` | 23 | None. Verify 25 links, two groups and six authored thick links. |
| Platform · `shop.orders` | 6 | `gateway`, `payments`, `db`, `events` |
| Platform · `shop.orders.payclient` | 4 | `http`, `payments` |
| [Shop](../Examples/shop.md) · `shop` | 4 | None |
| Shop · `shop.payments` | 2 | `orders`, `bank` |
| Shop · `shop.payments.retry` | 2 | `api`, `bank` |
| Shop · `shop.orders` | 3 | `checkout`, `payments` |

## First integration checks

Run these before trusting the generated screenshots. Record failing input and expected result with each check. The individual research programs use simplified parsers and clocks.

1. Run Platform and Shop **in one document**, separated by prose, then reverse them. Expect two independent roots named `shop`, seven views, root counts of 23 and 4, two different Orders interiors and separate histories. Repeat with two copies of Shop. Key by document revision, enclosing root block and path. The 007 prototype overwrites earlier entries when indexed by path alone.
2. Remove the closing bracket from `api[Charge API]` in Shop’s Payments block. Preserve its view declaration and report the actual source line. A live reader disables Payments and Retries, keeps Shop and Orders usable and preserves an unrelated root. A strict build fails on the original syntax error. Repair in place and verify the complete tree. Test a damaged view declaration separately without guessing its parent. The 007 scanner currently clears the run on a graph error.
3. Compare [the compatibility cases](https://github.com/steamfield/relay/blob/research-archive/evidence/003/README.md#cross-parser-cases) in marker-only, plain opt-in and direct modes. Include a missing endpoint and a missing marker. The [005 repeated-token example](https://github.com/steamfield/relay/blob/research-archive/experiments/005/ranges.mjs) uses `B[😀] --> B`, an invalid self-link. Expect `E_CONFLICT` before changing the last ID to `Z`. Also edit only the last ID in `B[😀] --> C --> B`, valid before and after. Verify both adapters preserve surrounding bytes.
4. Drive the same story sampler through the player and navigator. Use the [settlement check](#navigation-cases-to-repeat) to distinguish a selected outcome from the next step boundary. No prototype clock or parser is authoritative over the written contract.

## Integration sequence

1. Replay the [verified token edits](https://github.com/steamfield/relay/blob/research-archive/evidence/005/ranges.json) through the real parser with the source line prefixes intact. Reject a stale edit to the second of two identical fences. Use the [bounded scanner](https://github.com/steamfield/relay/blob/research-archive/experiments/003/scanner.mjs) in Node for the graph projection. Keep browser measurements separate until the byte counter works without Node globals. Feed the [platform source](../Examples/platform.md) through the selected Markdown and graph prototypes. Replace estimated rectangles with the measured font data. Connect view metadata before packing. Record the resolved graph, counts, source ranges and role inventory.
2. Generate the root and both interiors from scratch. Save a side-by-side comparison against the [target](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/languages/platform-switchboard-1120.png), original mock output and the strongest alternative. Use the [Plan 02](../Plans/02-static/02-feasibility.md) scorecard. Record viewport, figure content width, actual SVG scale and smallest effective label size. Test 1120, 720, 360 and 320 px viewports. With 16 px side margins the comparison slots are 1088, 688, [328 and 288 px](https://github.com/steamfield/relay/blob/research-archive/evidence/phone/README.md). Also measure the actual reference-page column separately. Compare an editor pane with the same content width. Demonstrate reflow with one added worker and longer labels.
3. Use actual sampled states to produce both reference posters and billing. Repeat the arrival, resize, hidden-tab and 350 ms navigation tests. Measure warm compilation, prepared data size and frame time with real geometry. Repeat the unannotated variants separately.
4. Show one unfamiliar author diagram to a designer and engineer. Trace its hardest path, inspect a grayscale still and check the first phone viewport. Identify any place that required help from the author.

## Type and component checks

Use the [002 cross-check](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md#layout-retest) as a control. Replace substituted ownership strings, stack counts, kind inference and board rows with resolved data. A row mirrors name and state. Reserve its mark, the board’s own detail, wrapped stack labels, shape insets, focus rings, ports, callouts and route text. Compare the system estimate plus 1 px per line against Atkinson at the same type scale. Include long identifiers, missing glyphs and a delayed or missing face. Verify line breaks and ink after rendering. Save the actual letterforms beside the reference images for design review.

Compare full arrangements at preferred and minimum widths. For Orders, narrowing the boxes changed a 277 × 1208 arrangement to 390 × 1166. For rr, the compact 323 px result introduced two crossing pairs at one point. Keep the better candidate at each width, reject collisions and then compare first-screen information and vertical travel. Do not assume that a narrower box makes the graph narrower.

## Layout cases to repeat

Start with [ELK E6](https://github.com/steamfield/relay/blob/research-archive/evidence/001/img/platform-base-elk-E6-heading-slot.png), the [same inputs](https://github.com/steamfield/relay/blob/research-archive/experiments/001/src/fixtures.mjs) and [scorer](https://github.com/steamfield/relay/blob/research-archive/experiments/001/src/score.mjs). Replace provisional dimensions before tuning. Compare one change at a time. Count affected routes as well as segment hits. The scorecard’s fit flag checks scale only. A fit can still hide a wrong connection.

| Case | What the spike showed | Required result |
| --- | --- | --- |
| Wide platform | 1032 × 1191 with zero crossings. One Notifier route crossed the heading. Retry was ambiguous. | Reserve the heading before routing. The [post-pass](https://github.com/steamfield/relay/blob/research-archive/evidence/001/headings.jsonl) still failed with measured 133 and 119 px headings on the recomputed graphs. No title or terminal hits. Check that a reader can associate each label with its route. Compare vertical scanning distance to the composed target. |
| 720 px, longer German labels, extra worker, reversed source | Naive stacking fit the 688 px slot but added two crossings and moved Payments far from Orders. Reordering pushed Reporting away from the replica. | Split by measured row width inside groups. Prefer keeping writers with their stores and inputs with their destinations. Keep separate Cache arrivals. Compare distance and crossing changes against [the variant runs](https://github.com/steamfield/relay/blob/research-archive/evidence/001/data/scorecard-variants.md). Never expose synthetic constraints as graph links. |
| [rr at 350 ms](https://github.com/steamfield/relay/blob/research-archive/evidence/001/img/rr-base-elk-final.png) | Static topology merged three Lock departures and ordered the agents 2, 3, 1, 4. | Protect every route used by a send, reply, retry or hold before port allocation. Show three separate paths at half distance. Preserve agent order 1 through 4 and matching Foreman rows. |
| 328 px article | Provisional Orders was 300 × 1160, Foreman 282 × 546 and billing 374 × 911. The platform root still needed 731 px. | Recompose both interiors, rr, billing and Foreman within the slot using real state boxes. Check first-screen facts and vertical travel. The static root alone may use a labeled keyboard-scrollable region with its outline outside the scroller after reflow fails. |

Measure ELK import, solve count, worst individual pass, total compile and main-thread delay separately. Compare a local worker with direct execution for browser compilation. Include cold first paste, fast successive edits and an aborted document switch. Verify published playback imports no engine. Record the retry bound and how a failed layout identifies competing elements.

## Navigation cases to repeat

Drive the [007 transition table](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md) through the same grouping and playback code as the generated diagrams. Test two instances, group entry, skipped ancestors, a sibling jump, an abandoned entrance and a second plate activated mid-transition. Verify destination, title, focus, announcement, history, checkpoints and arrivals together. At 360 × 640 show Back, the current name and the first readable part without clipped subtitles. Compare persistent outline focus and heading focus with 008.

Repeat [the motion preference regressions](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest). Normally Shop returns at 350 ms and its first transfer arrives once at 700 ms. If reduced motion was enabled inside Payments, Shop returns settled on step one even after full motion is restored. Check the cursor at 700 ms. Continue preserves the 2500 ms reading pause, then Payments sends at 3200 ms and the blocked attempt arrives at 3900 ms once. Selecting the final delivery pauses at 8500 ms. Continue reaches completion at 10000 ms. Repeat standalone and nested. Check the unstarted poster and a selected step separately. Repeat [the primary button focus checks](https://github.com/steamfield/relay/blob/research-archive/experiments/007/test/browser.mjs) through a label change and completion. Run [the neighbor ID cases](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#scanner-comparison) through the integrated parser before drawing counts or the outline.

## Playback cases to repeat

- Start with [step checkpoints and writes](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md#scale-retest). Compare the actual compiled story to full snapshots before, at and after each arrival. Repeat at 24 nodes and 160 phases. Record raw and compressed sizes, decoded memory and validation time separately for timeline, layouts and controls.
- Use one guarded playback gate. Test a 250 ms visible frame gap, a real tab switch, a long diagram, reduced motion, remount and a late seek into a destroyed instance. On resize the traveled fraction must survive a change in route length. Check a return to 350 ms separately from a later poster on an unstarted clock.
- Repeat ten two-player runs with real SVG and controls under recorded load. Include frame gaps, script, style, layout and paint. The [synthetic run](https://github.com/steamfield/relay/blob/research-archive/evidence/004/browser-summary.json) measured 0.20 ms p95 for callbacks but 25.3 ms p95 between gate updates. It cannot establish smoothness.

## Decision checkpoints

First generate checkout, the platform and both interiors from the verified graph records. Compare plain outputs as well as weighted routes. Review the phone and desktop stills before spending time on motion polish. Next inspect rr, Foreman and billing in static, selected and playing states. Finish with the real navigation, browser compilation and performance runs. Keep a separate verdict per output, width and input variant. Measure the actual column after margins at every viewport.

A broken reference, missing source fact, failed design cell or unverified required comparison keeps the proof open. Reproduce it, revise the shared rule and rerun affected comparisons. If the approach fails, record the rejected option and replacement experiment before retrying. The 008 study runs separately. Its findings may reopen 009 before 010.

## Failure policy

A missing edge, misleading emphasis, unreachable control or manual coordinate rules out that implementation. Distinguish a composition failure from a parser, font or clock error by retaining each intermediate result. Change the responsible rule, then repeat the failing case and the reference comparison. Prefer a simpler layout engine if Relay still has to replace the expensive engine’s routes.

**Exit evidence.** Submit one reproducible command, the exact inputs and outputs, a reviewer scorecard per width and one proposed contract for each module. Record any remaining nonblocking limitations and the measurements that would reverse the recommendation. No prototype dependency enters production implicitly.

Record the decision and checks in `evidence/009/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
