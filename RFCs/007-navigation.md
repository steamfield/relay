# RFC 007 · Test nested navigation and return

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [006](006-editor.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/007` |
| Product plans | [02](../Plans/02-static/02-feasibility.md), [06d](../Plans/03-motion/06d-nested-diagrams.md) · [P4, P5, P11](../Product.md#what-ships) |

Verify that the system preserves the visible state, place and controls when entering and returning. RFC 008 separately tests whether readers can use them to answer their question. Use the [three-level static platform](../Examples/platform.md) and the [two independent stories in the shop](../Examples/shop.md). A prepared set of stills and a simulated clock are sufficient for this spike.

## Experiment

- [x] Derive counts of 23, 6 and 4, paths and destinations from a shared model. Test duplicate names, reused IDs and a group header. The [harness](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md) uses placeholder drawings in place of the reference frames.
- [x] Exercise article, wide editor and 360 × 640 layouts with keyboard navigation, focus return, reduced motion and interruptions. Some placeholder subtitles clip. Real geometry and assistive technology remain open.
- [x] Reproduce the Shop 350 ms return and pending poster. Contrast Back with selecting an ancestor. Test independent clocks and [motion preference changes](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest) in a hidden parent.
- [x] Prepare the [facilitator script](https://github.com/steamfield/relay/blob/research-archive/experiments/007/human-script.md) for [008](008-readers.md). No reader observations have been collected.

**Handoff.** Use the [transition table](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md) for 009. Repeat [document isolation and broken-child recovery](009-proof.md#first-integration-checks) with the integrated parser. The placeholder model aliases same-name roots and can clear the run after a malformed graph. Test persistent outline focus separately. Carry the neighbor ID remedy into 014 and measure mistaken warnings before adopting them.

## Decision

Keep histories scoped to one diagram instance. If readers confuse Back and ancestor selection, change their names or placement and repeat. If an ID convention misclassifies a real part, document the smallest author-visible remedy and test it on both fixtures before freezing the contract.

**Exit evidence.** Supply a state transition table, focus targets, identity and boundary examples, the two return traces and the reader exercise. The technical result can feed 009 while 008 tests comprehension. Report mocked timing separately from runtime performance.

Record the decision and checks in `evidence/007/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
