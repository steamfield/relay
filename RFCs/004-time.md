# RFC 004 · Prove playback and payload costs

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [005](005-markdown.md), [006](006-editor.md), [007](007-navigation.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/004` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P3, P4, P5, P6](../Product.md#what-ships) |

Prove that any moment can be inspected directly and that a hidden page cannot silently advance it. Evaluate the existing local `@steamfield/ui` playback gate against a small elapsed-time controller. Keep story semantics in a pure sampler either way.

## Result

Use [the guarded playback gate](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md) and a step-entry checkpoint with timed writes. The [larger fixtures](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md#scale-retest) reversed the original payload recommendation. The synthetic two-player test measured 0.20 ms p95 callback time with either controller. Real drawing, native background tabs and package imports remain to be verified in 009 and 010.

## Experiment

- [x] Hand-encode a few timed actions from [the scenarios](../Scenarios.md) with fixed route lengths. Use a fake monotonic clock for correctness and a browser for frame cost. Test a simultaneous departure, an answer that reverses direction, a blocked send and a held resource whose task finishes.
- [x] Compare serialized snapshots with timed writes plus checkpoints. Jump in arbitrary order to one millisecond before, at and after each arrival. Use checkout at 3899 and 3900 ms and rr at 14800 and 15500 ms. Require identical facts, ordered outcomes and transfer distance.
- [x] Start from a nonzero poster. Toggle visibility, manual pause and reduced motion during a reply. Resize mid-flight. Destroy during a loop hold and remount. Track observer count, outstanding callbacks and any unintended restart.
- [x] Bundle the smallest enhancement path independently. Measure compressed code separately from CSS and figure data. Compare two active players for ten runs against the [engineering targets](../Architecture.md#proposed-engineering-checks). Mark synthetic rendering costs separately.

## Decision

Reuse the gate if its public entry respects explicit elapsed time, suspension and disposal without importing unrelated UI. Choose a local controller if adaptation requires competing clocks. Favor the smaller scene representation only where seeks remain correct and fast.

**Exit evidence.** Record traces, payload samples, bundle composition, cost distributions and where responsibility for the clock, sampling and DOM patches belongs. Remeasure against real geometry in the integrated proof.

Record the decision and checks in `evidence/004/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
