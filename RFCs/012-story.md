# RFC 012 · Compile time, state and transcripts

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 4

| Scheduling | Agreement |
| --- | --- |
| Requires | [010](010-foundation.md) |
| Can run alongside | [011](011-source.md), [013](013-geometry.md), [014](014-documents.md), [015](015-payload.md) |
| Directly unblocks | [016](016-render.md) |
| Owns | `src/story` |
| Product plans | [03](../Plans/02-static/03-source-and-story.md) · [P3, P4, P7](../Product.md#what-ships) |

Own the meaning of time in `src/story`. Consume the typed graph and action fixtures from the foundation. Export an immutable timeline, a pure frame sampler and an ordered explanation. No DOM, geometry or timer belongs here.

## State model

- [ ] Emit `start`, `settleAt` and `end` separately for each step. The outcome time is the final arrival or the step start without sends. Compile initial states and step boundaries from the [timing rules](../Language.md#time-and-state). Model retained work, message outcome and ownership independently. Validate phase duration, concurrent writes and legal acquisition or release against the preceding snapshot.
- [ ] Emit a checkpoint at entry to each step and ordered writes at each phase boundary. A random seek visits at most four phases. Compare the complete result with materialized snapshots, including the [dense and sparse retests](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md#scale-retest).
- [ ] Sample intervals including the start and excluding the end. During travel retain the incoming state. At arrival apply the writes together, derive mirrored rows and start the next phase. A caption-only step holds the preceding state. Keep the final result at the end.
- [ ] Supply layout with the union of links used by sends and holds across all phases, including blocked and reversed transfers. Include each physical route once and retain the uses that forbid a shared trunk.
- [ ] Emit resolved route ID, direction and fractional progress. Preserve all prior hops in the text account when a link is reused. Generate poster, settled-step selection and reduced-motion results through the same sampler. The transcript must include failures and continuing work.

## Acceptance

Compare shuffled seeks against a fresh evaluation on every [scenario](../Scenarios.md). Assert the complete frame immediately before, at and after each boundary. Check checkout at 3899, 3900, 6400 and 7100 ms and its inserted retry. Exercise rr release before results, a refused attempt followed by success, and Foreman’s separate answer deliveries. Reverse a reply and leak a lock in separate negative controls.

**Exit evidence.** Store expected state and transcript tables plus the first failing time from each negative control. Require identical results after replay and backward inspection. Report invalid nonfinite time or an unknown step without mutating the previous result.

Record the decision and checks in `evidence/012/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
