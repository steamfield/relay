# Plan: Relay static library

Skill: deliver. Profile: deliver.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-15. Timebox: none. Landing branch: deliver/feasibility.
Gate: npm run verify. Filtered tests: node --test tests/NAME.test.mjs. Typecheck: npm run check.
Worktree setup: npm ci. Shared checkout with disjoint files, no commit or merge.

## Spec

Delivery Phase 3 implements the reviewed RFCs 010–016. Owner approved implementation on the Phase 2.1 preview. Defer acceptance until outstanding human, host and platform evidence is available. No playback or publishing in this increment.

## Contracts

src/contract.ts owns the data exchanged between modules. Keep compiler, Markdown and static consumer imports separate. Keep source positions out of the wire representation. Reject invalid public input with a diagnostic and retain unexpected causes. See RFCs/Review.md for the prior review.

### Phase 1: Compile and export static diagrams
Depends on: none

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/source/, src/markdown/, tests/source.test.mjs, tests/markdown.test.mjs, evidence/011/, evidence/014/ | 011,014,Language | tests/contracts.test.mjs | astra | merged | shared | both adapters and recovery work |
| b | M | src/layout/, tests/layout.test.mjs, evidence/013/ | 013,DESIGN | tests/contracts.test.mjs | astra | merged | shared | bounded geometry and measured routes |
| c | M | src/payload/, tests/payload.test.mjs, evidence/015/ | 015,Language | tests/contracts.test.mjs | astra | merged | shared | scenes and view indexes checked |

#### Lane a brief
Port the bounded scanner and Markdown selection using raw ranges. Validate malformed input, repeated roots, recovery, Unicode edits, orphan commands and stale revisions. Break conflict detection and range mapping to prove tests.

#### Lane b brief
Port measured layout and verify all widths, crowding, cycle, reversed arrows and dense overflow. Add route distance samples and compact neighborhoods. Mutate clearance to prove tests.

#### Lane c brief
Implement independent bounded codecs. Corrupt versions, IDs, route lengths, checkpoints, timing, owners and tree membership. Break rejection to prove tests.

## Integration record

15 December 2026. All three lanes are integrated in the shared working tree. The lane status records integration only. No Git commit, merge or tag was made. The parent added the npm package, time model, static output, consumer and browser checks, CI workflow and gallery. See [foundation decisions](https://github.com/steamfield/relay/blob/research-archive/evidence/010/README.md) and [QA handoff](https://github.com/steamfield/relay/blob/research-archive/evidence/016/README.md).

Two reviews and a recheck produced [ten regression cases](../../tests/review.test.mjs). Fixes cover Markdown ownership and recovery, counts, narration, reserved names, render inputs, reverse messages and label positions. A fresh copy passed 153 tests, import checks and the packed consumer test. The owner checkpoint follows the generated static examples. The [validation follow-up](../03-motion/06e-validation.md) begins with 018. Keep the participant, device, design and packaged-host checks open in the [tracker](../tracker.md).
