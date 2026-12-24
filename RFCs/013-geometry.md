# RFC 013 · Place components and route connections

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 4

| Scheduling | Agreement |
| --- | --- |
| Requires | [010](010-foundation.md) |
| Can run alongside | [011](011-source.md), [012](012-story.md), [014](014-documents.md), [015](015-payload.md) |
| Directly unblocks | [016](016-render.md) |
| Owns | `src/layout` |
| Product plans | [04](../Plans/02-static/04-layout-and-components.md) · [P0, P1, P5](../Product.md#what-ships) |

Implement `src/layout` with the selected engine and measured boxes. Use the foundation’s graph and state inventories. One geometry plan must support the poster, arbitrary seeks and selected SVG export without re-running placement on a frame.

## Inputs from research

Port the [009 regression cases](009-proof.md#layout-cases-to-repeat) and record the selected settings and pass limit. Require the story inventory to identify every physical link used for traversal in either direction, refusal, retry or ownership. Allocate those lanes before any static trunk sharing. Test for overlapping animated segments even when they share a source. Check the entire group heading rectangle, label-to-route association and authored peer order independently of the crossing count.

## Placement and routing

1. Compute maximum component bounds across all states. Include stacked outlines, group headings, six-row boards, route labels and independent lock indicators. Count every line of a wrapped interior count. Apply the [type policy](../Architecture.md#pay-for-layout-once) to each role. Cache by display text, style, available width, state inventory and metric version. Compare the complete preferred and minimum arrangements. [Orders became wider](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md#layout-retest) when given narrower components.
2. Place ranks deterministically with stable ties. Split crowded ranks, then align stores near writers and peers near matching rows. Protect boundary neighbors and return channels. Layout coordinates cannot depend on a fixture ID.
3. Allocate ports, arrowhead clearance and route lanes. Merge only compatible static segments. Preserve separate identities and distance tables for reverse and animated paths. Check intersections after rendering labels. Retry with bounded extra spacing and return `E_LAYOUT` with the conflicting elements if recovery fails.
4. Prepare wide, compact and distinct step neighborhoods. Include relevant owners and outcomes. Keep geometry stable within the step and use shared data for repeated neighborhoods. Report memory and serialized size at the documented limits.

## Acceptance

Compare serialized geometry across repeated builds and actual browser text extents at 320, 360, 720 and 1120 px. Exercise a cycle, opposing arrows, disconnected parts, long names, missing fonts and an extra service. Trace the retry, replication and Payments routes in [the platform](../Examples/platform.md). Reject overlap with unrelated nodes or labels. Require both interiors and all reference stories to fit a [328 px article slot](https://github.com/steamfield/relay/blob/research-archive/evidence/phone/README.md) at 360 px. Subtract any figure chrome before packing. Test the 288 px slot at 320 px for page overflow. Measure effective type after the final SVG transform. Preserve an accessible overflow path for the dense root.

**Exit evidence.** Save geometry, collision reports, visual deltas against the integrated proof and the effect of each corrective pass. Show that a deliberately undersized clearance fails the test.

Record the decision and checks in `evidence/013/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
