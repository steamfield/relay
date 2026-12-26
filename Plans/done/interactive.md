# Plan: Relay interactive package

Skill: deliver. Profile: deliver.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-15. Timebox: none. Landing branch: deliver/feasibility.
Gate: npm run verify. Filtered tests: node --test tests/NAME.test.mjs. Typecheck: npm run check.
Worktree setup: npm ci. Shared checkout, disjoint ownership. Phase 3 is uncommitted. Do not commit or merge.

## Spec

Implement the reviewed RFCs 017–019 and exercise the same editing, playback and nested journeys as the integrated proof. The user prioritizes zooming the complete camera on direct node activation. See RFCs/Review.md. Preserve the static fallback. The parent owns player mounting, SVG motion, package entries, preview and integration checks.

## Contracts

src/player/types.ts owns the checkpoint, paint and control APIs. Connect named roots using data-relay-root, figure IDs and one inert script[data-relay-index]. A failed mount leaves all figures readable. Commands return Result with contextual errors.

### Phase 1: Interactive author and reader preview
Depends on: none

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/player/controls.ts, src/player/controls/, src/player/clock.ts, src/player/controls.css, tests/controls.test.mjs | 017, player/types | tests/story.test.mjs | astra | merged | shared | step and playback journeys work |
| b | M | src/explorer/, tests/explorer.test.mjs, evidence/019/ | 019, player/types | tests/markdown.test.mjs | astra | merged | shared | camera and reversible navigation work |
| c | M | src/publish/, src/contract.ts, src/source/selection.mjs, src/source/arguments.mjs, tests/publish.test.mjs, evidence/018/ | 018, 06e | tests/markdown.test.mjs | astra | merged | shared | remark and validation work |

#### Lane a brief
Wrap the clock behind stable player controls, guard invalid state, test interruption, replay, looping, suspension and motion changes. Mutate a boundary and prove failure.

#### Lane b brief
Validate scoped figures, expose controls over measured nodes and groups, zoom the entire view and restore focus, scroll and checkpoints. Test malformed roots, interruption and resize. Break navigation and prove failure.

#### Lane c brief
Compile whole documents, expose validation and remark integration with safe generated nodes. Test malformed input, strict and interactive recovery, repeated documents and agent diagnostics. Break positioning and prove failure.

## Integration record

15 December 2026. The three lanes are integrated in the shared working tree. The status records integration only. No Git commit, merge or tag was made. The package entries, SVG playback, authoring preview, browser checks and packed consumer are covered in the [QA guide](https://github.com/steamfield/relay/blob/research-archive/evidence/017/README.md). See [publication](https://github.com/steamfield/relay/blob/research-archive/evidence/018/README.md) and [navigation](https://github.com/steamfield/relay/blob/research-archive/evidence/019/README.md) for the separate checks.

## Review log

Review found a premature bank reply in Paid, controls outside the tablet viewport, a collapsed reduced-motion transcript and a stale destination after deleting a neighboring diagram. The recheck also caught lost selection after editing an unrelated node and scrolling the page instead of the inner delivery list. The [preview tests](../../tests/interactive.test.mjs) cover the fixes. Both the working tree and a clean install passed 192 tests, bundle checks and the packed consumer check.

## Follow-ups

Pause before 020 for owner QA of motion, nested exploration and editing. Keep Firefox, physical devices, screen readers, reader comprehension and third-party host checks open. The shared reader will own revision handling across hosts. The demo currently holds edits in memory.
