# RFC 019 · Navigate connected diagrams

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 7

| Scheduling | Agreement |
| --- | --- |
| Requires | [014](014-documents.md), [017](017-player.md) |
| Can run alongside | [018](018-publish.md) |
| Directly unblocks | [020](020-reader.md) |
| Owns | `src/explorer` |
| Product plans | [06](../Plans/03-motion/06-publishing.md), [06d](../Plans/03-motion/06d-nested-diagrams.md) · [P4, P5, P11](../Product.md#what-ships) |

Implement `mountExplorer` over an ordered set of already rendered figures and a validated view index. Put the interaction in `src/explorer`. The index describes topology. Each player retains responsibility for its own story.

## Navigation

- [ ] Decode the index through 015 before mutating any DOM. Match every referenced figure and control to exactly one target inside this root. Reject missing, repeated or foreign targets. On failure return `E_PAYLOAD`, expose all titled static figures in order and leave other roots untouched. Test an all-static hierarchy and a mixed one against the foundation samples.
- [ ] Use the resolved outline for stacked component counts, current path and destination controls. Bind semantic controls to measured bounds. Make named group headers independently activatable. Leave leaf components inert. A static hierarchy must work without a player clock.
- [ ] Keep a per-instance visit stack, current path, focus return and checkpoints by view. Follow the [visit rules](../specs/2026-12-14-nested-diagrams.md#visit-history) and [transition table](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md). Verify focus when the initiating control has disappeared after resize. Apply live motion changes to every saved checkpoint. Restore the selected outcome before a player can paint. Match the [standalone cursor, remaining reading time and next action](009-proof.md#navigation-cases-to-repeat) on return. Preserve the host’s browser history. Opening an interior pauses the previous player explicitly before detaching it.
- [ ] Zoom the entire graph around the chosen component. Check that adjacent nodes and links scale with it before the child comes into focus. Reverse the camera on return and restore the scroll position at the same width. Fade briefly on distant jumps and switch instantly with reduced motion. Cancel any superseded entrance. Restore the last frame paused or its original unstarted/completed state. Never infer cross-level event synchronization.
- [ ] On a verified document edit retain surviving paths, otherwise use the nearest surviving ancestor or a fresh root. On print, failed enhancement or teardown restore all titled figures in order. Remove hidden players and handlers.

## Acceptance

Construct a test document from the block index and core figure results. Run [the shop journey](../specs/2026-12-14-nested-diagrams.md) by touch, keyboard and pointer, including the 350 ms interruption, a sibling jump and reduced motion while inside. Test two identical roots and rapid transitions. At 360 px preserve the current title and the entry to the outline. Verify no hidden clock or automatic scroll.

**Exit evidence.** Keep position, focus and event traces plus a capture of each level. Prove the arrival fires once after Continue and that no state from a separate child story changes the parent.

Record the decision and checks in `evidence/019/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
