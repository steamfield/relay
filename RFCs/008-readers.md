# RFC 008 · Compare comprehension and reuse

**Phase 2 handoff.** All [18 presentation checks](https://github.com/steamfield/relay/blob/research-archive/evidence/008/study/README.md) passed. The three study modes use isolated illustrations. The human exercises and the reuse decision remain open.

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [002](002-type.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [006](006-editor.md), [007](007-navigation.md), [009](009-proof.md) |
| Directly unblocks | [010](010-foundation.md) |
| Owns | `experiments/008` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P0, P4, P5](../Product.md#what-ships) |

**Schedule.** Resume after the [working demo decision](../Plans/tracker.md#working-proof-of-concept). Participant sessions and the 18-condition study setup are outside that checkpoint. A successful owner walkthrough supplies no participant results.

Determine which parts of Relay’s visual and interaction model earn their cost. The [original sites](../Problem-statement.md) set the floor, while a plain diagram must justify adoption before motion enters the comparison.

## Comparison handoff

The comparator and participant materials serve different purposes. The old mock URLs are ineligible for sessions. Use the [matched timeline](https://github.com/steamfield/relay/blob/research-archive/evidence/008/README.md#matched-comparison-and-current-recommendation) for the held question. Retire both shorter drafts from participant comparisons. The keyboard test found step-start behavior and the phone preview compromised text and badge visibility. Keep Relay’s outcome selection and dedicated compact layout in 009. Check alternatives through supported APIs before 010. After the presentation checks pass, run the [moderator protocol](https://github.com/steamfield/relay/blob/research-archive/experiments/008/protocol.md) with [blank sheets](https://github.com/steamfield/relay/blob/research-archive/experiments/008/blank-sheet.md) and record actual answers before closing this RFC.

## Experiment

- [x] Reproduce the same plain graphs in stock Mermaid and Beautiful Mermaid. Recreate the held question in Cinegram and the closest supported Mermaid ordered animation. Start with [the baselines](https://github.com/steamfield/relay/blob/research-archive/mocks/01-baselines.html). Record versions, source length, setup, unsupported facts, page edits and resource cost. Save equivalent accompanying text wherever a tool cannot represent an event.
- [x] Build and verify the [study presentation](https://github.com/steamfield/relay/blob/research-archive/experiments/008/protocol.md#validate-the-study-before-inviting-readers) in `experiments/008`. The [old links](https://github.com/steamfield/relay/blob/research-archive/mocks/study/README.md) mix treatments, omit peers and expose answers. Require the manifest and passing results for all 18 story, mode and width combinations before participant exposure.
- [ ] Use the verified presentation for at least three counterbalanced formative sessions. Rotate still, manual selection and playback across rr, Foreman and billing. Ask the [scenario questions](../Scenarios.md) before explaining controls. Include 360 by 640 within page margins.
- [ ] Compare a completed task that still holds its lock with a released one. Check whether the held question obscures continuing peers. Record incorrect answers, time to recover, the first missed cue and reliance on motion. Keep formative participants separate from release cohorts.
- [ ] Evaluate whether an existing renderer or player can supply these outputs through a supported boundary. Document which behavior would require a fork, per-diagram edits or sending private source elsewhere.

## Author and navigation sessions

Run these alongside the matched comparison. Start independently with the [source examples](../Language.md#a-complete-example), [shop task](../specs/2026-12-14-nested-diagrams.md#decision-test) and existing boards. Use the exercises from [003](003-grammar.md) and [007](007-navigation.md). Identify every artifact a participant saw. A missing interaction stays untested until it can be exercised.

- [ ] Use the [paper cards and scoring key](https://github.com/steamfield/relay/blob/research-archive/experiments/003/author-task.md). Ask three Mermaid authors to write a refusal, a two-hop answer under one caption and a hold independent of task state. Have them add an interior and rename its visible label. Compare annotated and unprefixed forms. Ask what survives in an ordinary viewer. If two stumble on the same rule, revise it and repeat with the affected compatibility cases.
- [ ] After both author cards, run the [boundary ID exercise](https://github.com/steamfield/relay/blob/research-archive/experiments/003/author-task.md#boundary-id-exercise). Record accidental merges and changes to legitimate abbreviations separately. If the hint causes authors to split one real neighbor into two parts, revise it before adoption.
- [ ] Run the [five-reader Shop exercise](https://github.com/steamfield/relay/blob/research-archive/experiments/007/human-script.md) before any demonstration. Compare heading focus with retained focus on a persistent outline entry. Check spoken location once with a screen reader. Repeat with real geometry if placeholder clipping or simulated time affects a result. Record their first action, incorrect destinations, recovery, use of Back versus the path and whether they think the child advanced its parent. Test article and phone. Recheck the interaction after a repeated miss.
- [ ] Keep anonymized observations and retests with this study. Return decisions to 003 and 007 and repeat affected parts of 009. [010](010-foundation.md) needs these results before production. Keep all formative work separate from [026](026-pilot.md).

## Decision

Recommend reuse when it preserves source semantics and the visual floor across both widths. Route a comprehension miss shared by all treatments to static composition. If only playback fails, revise timing and repeat. Record unavailable competitors or participants as pending and identify the precise comparison still needed.

**Exit evidence.** Supply the matched sources, captures, passing study manifest, anonymized observations for story comparison, authoring and navigation, reuse recommendation and specific checks for the production renderer. This study cannot count as R1 or R3.

Record the decision and checks in `evidence/008/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
