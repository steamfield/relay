# 06d · Explore nested diagrams

**Required for v1 · P11 and R6.** Build the navigator in [019](../../RFCs/019-explorer.md) before the apps. Verify it across all hosts in [024](../../RFCs/024-candidate.md) and score R6 in [026](../../RFCs/026-pilot.md). Complete the shared interactive navigator across every host and verify the existing document grouping from [06](06-publishing.md).

Read the [reader journey and acceptance test](../../specs/2026-12-14-nested-diagrams.md), [view declarations](../../Language.md#view-declarations) and [shop fixture](../../Examples/shop.md).

## 1. Verify the shared document structure

- [ ] Verify [platform](../../Examples/platform.md) root and interior counts of 23, 6 and 4. Confirm the two Orders labels resolve to different IDs. Resolve outside neighbors by direct adjacency and ID. Verify renamed labels do not detach the child. Share the result across JS document rendering, remark, the web reader and the verified VS Code preview. Keep each source range intact.
- [ ] Test a group header with an interior, identical local IDs on different levels, repeated examples, intervening prose, a missing ancestor, duplicate path, unknown target, missing marker, malformed child and limit failures. Read valid siblings even if one branch fails. Verify a strict build points to the offending declaration.
- [ ] Compare the four ordinary graphs with their marked equivalents under the two pinned Mermaid parsers. Check actual rendering separately. Verify print and disabled scripts retain all maps, paths and explanations.

## 2. Navigate and preserve the explanation

- [ ] Compare desktop and phone entry against the [motion reference](https://github.com/steamfield/relay/blob/research-archive/evidence/009/motion.mp4). Verify that the whole map zooms through Orders and Payment client and retraces both levels. Check offscreen anchors, unrelated branches, rapid reversal, reduced motion and a scrolled parent.
- [ ] Add a navigator around the existing figures. Test pointer, touch and keyboard entry, a sibling jump, Back, ancestor selection, outline dismissal and focus return. The visible path, selected outline entry, heading, drawing and player must always agree. Include a static root and an all-static tree.
- [ ] Repeat the [navigation traces](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md), 350 ms interruption and pending poster cases in the spec. Restore full motion after changing preferences inside a child. Verify the settled parent caption and route before pressing Continue. Change width while inside, tab away, enable reduced motion, then return. When motion is disabled apply the existing settled-step rule. Confirm no hidden clock, duplicated arrival or automatic restart. Change destinations during an entrance and destroy the reader mid-transition.
- [ ] Capture article, editor and phone views. Compare leaf diagrams with standalone renders. Verify focus order, spoken location, text size, contrast, overflow, controls and failure recovery on the actual surfaces.

## 3. Prove portability

- [ ] Paste the full example in Playground, open Retries, select and export `attempt`, verify a detached child requires parents, copy the system, then open it in VS Code and Read. Edit a parent label and confirm the path updates. Delete the selected child and check the surviving ancestor. Break a reference, repair it and confirm that stale exports remain unavailable until repair.
- [ ] Publish with remark. Disable enhancement and read the same facts. Compare the separate graphs in a Mermaid host. Run R6 on the frozen candidate with five fresh readers before they see the shop solution. Use the separate author exercise from 02 as supporting evidence. Record device, errors and completion time. Check the original mixed document still behaves identically.

**Exit.** Supply the source, before and after navigation captures, cross-host results and observed task outcomes. Include the decision and documented limits in [08](../04-release/08-package-and-handoff.md). Include the R6 record in [07](../04-release/07-quality-review.md).
