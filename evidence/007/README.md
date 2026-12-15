# RFC 007 · Nested navigation and return

RFC [007](../../RFCs/007-navigation.md) · Research by Sonnet 5.5 with a checkpoint retest by Astra · 2026-12-14 (machine date in `data/environment.json` is UTC and reads 12-15)

**State.** Machine evidence is complete. Human evidence is pending: no reader, author or assistive-technology user has touched this harness. Under the [engineering guide](../../RFCs/README.md#scheduling), 007 supplies the technical evidence and [008](../../RFCs/008-readers.md) owns the participant observations. Both are needed before the foundation decision.

## Document limits found during review

Running `buildModel(platform + "\n\n" + shop)` with the original documents yielded seven views and only five path keys. Both outlines showed four parts. Removing the closing bracket from `api[Charge API]` in Payments dropped the valid Orders view too. The original harness tests one run at a time and recovers from a bad path only. The [first 009 checks](../../RFCs/009-proof.md#first-integration-checks) require per-root indexes and independent recovery of a known child declaration. Do not reuse the placeholder document parser for production.

## Scanner comparison

Run `node experiments/007/compare-scanner.mjs` from the project root. The [comparison](../../experiments/007/compare-scanner.mjs) feeds the same edited fences to the 003 scanner and the 007 model separately. The placeholder parser below merges two declarations. The scanner rejects both examples with `E_CONFLICT` and ranges for both declarations. Giving the new parts the IDs `wcache` and `pending` restores the correct seven and three local parts. Removing the first duplicate in a control copy caused the expected rejection assertion to fail. The unchanged script passed.

A single declaration still leaves author intent ambiguous. In Retries, both `bank[Bank file]` and `bank[Provider]` pass scanning and remain the parent’s card provider at the boundary. The latter could be an intentional abbreviation. Changing the former to `file[Bank file]` and updating its send makes it local. [008](../../RFCs/008-readers.md) tests the proposed hint before a decision on whether to ship it. This comparison does not exercise an integrated parser and navigator.

## Motion preference retest

The first tests checked the time and Continue button after restoring motion. They missed the visible frame. The first fix preserved a selection but sought the step end. The cross-RFC review found that this skipped the reading pause and treated inspection of the final delivery as completion. [Five tests failed](data/settlement-control.txt) against that version. The current harness uses the [language timing](../../Language.md#time-and-state).

The [updated navigator](../../experiments/007/src/nav.mjs) stores the selected outcome separately from elapsed time and settles paused and playing checkpoints across all views. The [new regressions](../../experiments/007/test/nav.test.mjs) failed on the original behavior for playing, hidden and manually selected views. Each now shows the same settled Shop frame with no transfer after the round trip. Selection seeks to the final arrival at 700 ms. After Continue the next departure is 2500 ms later at 3200 ms. Payments’ blocked attempt reaches the provider at 3900 ms. Selecting the final delivery at 8500 ms stays paused with Continue until playback reaches 10000 ms. The browser check also verifies the caption and absence of transfers. A fourth test rejects invalid step indices without changing the poster.

Removing the selection assignment and index guard reproduced [four failures](data/round-trip-control.txt). The latest run after the timing correction passed [30 model tests](data/node-tests.txt) and [152 Chromium checks](data/browser-run.txt). The eight-defect run below covers the original harness. Reproduce the revised suite with `npm test` in `experiments/007`.

## Decision

Keep one navigation history per diagram instance and use the semantics below. They passed every machine check, and the checks fail when each of eight specific defects is introduced. Whether readers understand them is untested.

| Question | Decision | Why |
| --- | --- | --- |
| Scope of history | One visit stack per reader instance. Two readers over one document share nothing (test `histories are scoped to one diagram instance`). | Matches the RFC decision; nothing in the trials argued against it. |
| Back | Pops the last settled visit, including sibling jumps. Its accessible name names the target ("Back to Retries"). Hidden at the root. | Spec: Back retraces visits. |
| Choosing an ancestor | Goes straight to it and truncates the stack at that ancestor's last visit. If the ancestor was never visited (deep link from the outline), it replaces the current view and pushes nothing. An outline entry that is an ancestor of the current view behaves the same as the path. | Rejected alternative: push the current view first. With it, Shop › Orders after Retries gives history of four, and Back from the re-selected Shop goes forward to Orders (`data/model-traces.json`, `ancestor-push`). That is the Back/ancestor confusion the RFC warns about. |
| Entrance interrupted by a jump | The abandoned destination is never a visit, the last choice wins, one announcement. Exception: if the reader used a control that lives in the entering view (a plate inside Payments), that view counts as visited. | Back after the first case returns to the origin instead of an unseen view. The exception keeps the path (Shop › Payments › Retries) and Back (to Payments) consistent. |
| Time | Each view has its own checkpoint. Leaving freezes the visible view at its exact time. Only the visible, playing view advances. A hidden tab, an entrance and reduced motion never advance anything. Returning never resumes. Poster views stay on the poster. | The 350 ms trace below. |
| Reduced motion | Entering is instant. Enabling it settles the current step (350 ms becomes the last arrival of step 1, 700 ms) and stops playback; step buttons replace Play. Returning to full motion needs an explicit action. | Settled-step rule in `DESIGN.md` and `Language.md`. |
| ID convention | Keep "a reused ID of a drawn direct neighbor is that neighbor". It misclassifies a new part that reuses such an ID, silently. The smallest remedy is a different ID (tested on both fixtures). Add two cheap diagnostics to the contract: the same ID declared with two different labels inside one block, and a child label that differs from its parent's label for a boundary ID. | See Identity below. |

Stopping condition. The RFC's Decision and Exit evidence sections served as the stopping condition: one harness, one pass of each listed trial, one negative control, then a restored run. I did not write a separate pre-registration before the first run.

## Evidence

### Identity and boundary (node tests, `test/model.test.mjs`)

All counts are derived from one model (`src/model.mjs`). The browser trial `one-model` (54 checks) reads the DOM for every view of both fixtures and compares heading, path, outline mark, drawn part counts, dashed part counts and cue counts with the model.

| Check | Result |
| --- | --- |
| Platform interior counts | 23, 6 and 4. Boundary parts: 4 in Orders (`gateway`, `payments`, `db`, `events`) and 2 in Payment client (`http`, `payments`). |
| Two "Orders" labels | Different IDs (`orders`, `db`). Only the service plate opens. Accessible names are "Orders (service, Kotlin)" and "Orders (store, Postgres)". |
| Direct-neighbor IDs | Boundary parts: dashed, outside the count, never a destination. `http` is interior in Orders and a boundary part in Payment client. A view targeting a boundary part is `E_REFERENCE`. |
| Reused unrelated ID | `events` reused for a part in Payment client stays local (count 5), because `events` is not a neighbor there. |
| Reused neighbor ID (the misclassification) | A new part given the ID of a drawn neighbor merges into the boundary part. Platform `db` in Orders stays at 6 interior, shop `orders` in Payments stays at 2. Both fixtures show the same-ID-two-labels signal and the label-drift signal. With a different ID the counts become 7 and 3. A third variant (`shop+collision-drift`, neighbor not otherwise relabelled) is caught only by label drift. |
| Group header | A named group `services` opens its own view: 4 members, 9 outside neighbors (union outside the group). Member Orders keeps its own plate. In the browser the group header is a button. |
| Renamed labels | Titles, path and outline follow the parent label; the child stays attached by ID. A same-label part with a different ID is not treated as a neighbor. |
| Errors | `E_REFERENCE` (orphan, boundary target), `E_CONFLICT` (duplicate with both locations) and `E_SYNTAX` (root without title). Valid siblings still read. |

Not measured: how often label drift would fire on a legitimate abbreviated label. Treat it as a warning until that rate is known.

### State transitions and focus targets

[data/transition-table.md](data/transition-table.md) is generated by running the real navigator, not typed. It covers Back at root, plate entry, outline entry in sheet and persistent modes, Back after each, ancestor choice, Back after a sibling jump, both interruptions, Back during an entrance, reduced motion and teardown.

Focus targets in summary:

| Moment | Focus |
| --- | --- |
| Entering from a plate or from a closed or sheet outline | The new heading (`h2`, `tabindex=-1`), after the entrance settles. Reduced motion: immediately. |
| Entering from the persistent outline in a wide editor | Stays on the activated outline entry, which becomes the current location. The heading is not focused. This differs from the spec's reduced-motion sentence and is my choice, so it needs screen-reader and reader testing. |
| Back to a parent | The control that left it: the plate (`node:payments`), or the persistent outline entry. If the child was entered from a closed outline, the Explore system button. |
| Ancestor choice | The plate that left that ancestor, or the heading if the ancestor was never visited. |
| Outline open | The current entry. Escape or Close returns to Explore system. The phone sheet traps Tab. |
| Play, Pause, Continue, Replay | One stable control; focus stays on it through relabelling and at completion. |
| Disclosure button in the outline | Toggles only; focus and current view unchanged. |

Defect found by the trials and fixed in the harness: re-rendering the player dropped focus to the page when Play became Pause. The contract needs a stable control identity across relabelling. Negative-control defect D8 reproduces it.

### Return traces (browser, simulated playback clock, real entrance timers)

Source: `data/browser-traces.json` `root350`, with screenshots `shots/trace-*.png`. Transfer duration is the language's 700 ms; a transfer at 350 ms is at fraction 0.50.

1. Shop, Play, advance 350 ms: transfer `orders>payments` at 0.50.
2. Open Payments (static, no player). Shop is `paused@350`. Five seconds pass: unchanged.
3. Open Retries: poster, "Play from start". Play it to completion (6400 ms): `done@6400`. Shop still `paused@350`.
4. Jump to Orders from the outline. Path is Shop › Orders. History is Shop, Payments, Retries.
5. Back: Retries, still `done@6400` after 2000 ms more. Back: Payments, focus on the Retries plate. Back: Shop, `paused@350`, transfer at 0.50, button "Continue", focus on the Payments plate. A further 1000 ms changes nothing.
6. Continue, advance 350 ms: the transfer arrives once (`charge:orders->payments`, exactly one Shop arrival, none from the inner story).

Ancestor variant: from Orders choose Shop in the path. Shop is `paused@350`, history empty, Back gone, focus on the Payments plate.

Pending poster: Shop poster, open Payments, Back. Caption, "Play from start" and `poster@0` are unchanged.

Interruption (real 240 ms entrance timers): Payments entrance interrupted by an outline jump to Orders settles on Orders with history `[shop]` and one announcement. Operating Retries during the Payments entrance keeps Payments in history. Two quick Backs settle on Shop. A pointer interruption 60 ms apart behaves the same. No timers remain afterwards.

### Keyboard, reduced motion, responsive

- Keyboard (`keyboard`, 10 checks): Tab reaches the Payments plate; Enter enters; Space enters Retries; Shift+Tab reaches Back and Enter returns focus to the Retries plate; Enter opens the outline at the current entry; Escape dismisses; disclosure buttons toggle without navigating. Observed Tab stops are in `browser-traces.json` `keyboardStops`.
- Reduced motion (`reduced-motion`): emulated at load and switched at runtime while a transfer is in flight. No entrance animation; heading focused at once; one announcement; step buttons replace Play; the step is settled; a round trip changes nothing; full motion needs an explicit action.
- Tab away (real clock): the story does not advance while hidden, including a stray 500 ms tick; after a reduced-motion round trip and return there is no catch-up, no restart and no duplicated arrival. Hiding is simulated by overriding `document.hidden` and dispatching `visibilitychange`.
- Width change inside Retries (1120 to 360 to 680): same view, history and checkpoints; the outline switches mode and closes.
- Teardown, mid-entrance and mid-play: no timers, animation frames or listeners remain; the host is empty; no errors afterwards.

Layout measurements (px, headless Chromium, placeholder layout):

| Surface | Result |
| --- | --- |
| Article, 680 wide, platform root | Outline closed by default. Opening it pushes the figure from y 129 to y 268. |
| Wide editor, 1120 | Persistent outline, 260 wide, figure beside it (x 289). No Explore button needed. |
| 360 × 640, Payment client | Back at y 40–76, heading at y 137–165, figure from y 191, first part ends at y 277. All inside 640 without scrolling. The path folds to "… › Orders › Payment client". The sheet leaves the bar (Back, path, Explore) visible and covers the figure until dismissed. |
| 360 × 640, 23-part root | No sideways scroll in any view of either fixture. The root figure is 1322 px tall, so the root is a long scroll on a phone. The Explore button stays reachable at scroll position 0 and after scrolling 700 px (sticky bar). |

The phone bar wraps to two rows at 360 (Back and path, then Explore system). Part boxes clip subtitles at the placeholder size. Both belong to layout and type work (001, 002), not to navigation.

### Negative control and restored run

Order of events, all in `experiments/007`:

1. `npm run negative-control` copied each source, applied one defect, ran the node tests and the 152 browser checks, and restored the source. Baseline before any defect: 0 failures.
2. All eight defects were caught. The restored sources are byte-identical to the originals (`data/negative-control.json`, `restoredIdentical`).
3. `npm test` then ran the restored code: 25 of 25 node tests and 152 of 152 browser checks passed. The [original inputs](data/inputs-before-retest.json) match `originalDigests` in the control file. [Current inputs](data/inputs.json) cover the motion preference retest.

| Defect | Caught by |
| --- | --- |
| D1 child playback writes the parent's checkpoint | 3 node tests, 9 browser checks |
| D2 ancestor choice keeps its own history entry | 1 node test, 1 browser check |
| D3 Back focuses the heading, not the originating control | 1 node test, 6 browser checks |
| D4 interrupted entrance recorded as a visit | 1 node test, 3 browser checks |
| D5 hidden tab keeps advancing | 1 node test, 1 browser check |
| D6 reduced motion does not settle the step | 1 node test, 4 browser checks |
| D7 neighbor IDs counted as new parts | 6 node tests, 5 browser checks |
| D8 player re-render drops focus | 2 browser checks |

An earlier negative-control pass found D4 detected only by a script crash and D5 not detected in the browser. I fixed the trial (a null-safe click and a stray tick while hidden), added the focus assertion for diagram-origin Back and the two-instance test, and ran the control again from scratch. The table above is that final pass.

## Reproduce

```sh
cd experiments/007
npm install            # playwright-core 1.63.0 only, locked by package-lock.json
npm run negative-control
npm test               # writes evidence/007/data
npm run serve          # harness for a facilitated session
```

Pinned: Node v24.21.0, playwright-core 1.63.0, headless Chromium 153.0.8010.12 on darwin arm64. No other dependency. `node_modules` is ignored by `experiments/007/.gitignore`. The harness runs from `experiments/007/web` and `src`, served on an ephemeral loopback port.

Inputs: `Examples/platform.md` (sha256 `3289f8c8…`) and `Examples/shop.md` (`01727cd9…`) unchanged, plus twelve derived variants whose edits are listed with full digests in `data/inputs.json`. Harness source digests are in the same file. Substituted inputs: a line-based flowchart scanner inside the 248-line `src/model.mjs` stands in for the real parser (003, 011); hand-placed reference frames from `mocks/` were not used, the harness draws its own layered placeholder layout; story timing follows `Language.md` (700 ms per sending phase, step length the greater of 3200 ms and travel plus 1500 ms). Replace all three in 009 or 010.

Data in `data/`: `browser-checks.json`, `browser-traces.json`, `model-traces.json`, `transition-table.md`, `negative-control.json`, `node-tests.txt`, `inputs.json`, `environment.json`, `shots/` (eleven screenshots from the final run).

## Timing: mocked and measured

Playback time is a simulated clock driven by test calls, except for the single real-clock tab-away trial. The 240 ms entrance is a harness constant with a real timer. No frame rate, layout cost or runtime performance was measured. The 350 ms, 700 ms and 6400 ms values describe story time, not performance.

## Human evidence: pending

Prepared: [../../experiments/007/human-script.md](../../experiments/007/human-script.md). It holds the five-reader formative script (the shop overview, "Where is the charge waiting, what tries again, and after how long?", then "find what closes the order and return"), the recording fields, the keyboard and reduced-motion repeat, and the R6 separation. No participant, rating, completion time or quote exists. These are untested:

- Wrong turns, first clicks, hidden destinations, lost place, and whether readers think the inner story advanced the outer one.
- Whether readers confuse Back with the path. The machine trace shows the likeliest case: after a sibling jump the path reads Shop › Orders while Back goes to Retries.
- Whether "Explore system" is found unprompted at 360 and at article width.
- The R6 threshold (four of five within 90 seconds) and the author exercise.

## Known limitations

- Headless Chromium only. No Safari, Firefox, real touch device or real phone. Touch was a single tap sequence in an emulated touch context.
- No screen reader. Roles, names, live-region text and focus targets are checked in the DOM; spoken output is not. The persistent-outline focus choice and the single announcement need a real screen reader.
- The layout is a placeholder. Legibility at 360 (12 px text, clipped subtitles, a 1322 px tall root) says nothing about the real renderer.
- Depth beyond three levels, shared children, cross-file references, long titles, right-to-left text, forced colors, print and no-script reading are untested. The last two belong to 06d.
- Source-range integrity, remark and the VS Code preview were not exercised.
- Label drift false-positive rate is unmeasured.

## Affected consumers

- 009 (integrated proof): take the transition table, focus targets and the two return traces as the behavior to reproduce on real output.
- 003 and 011 (grammar, source): diagnostics for same ID with two labels and for boundary label drift; the `E_REFERENCE` message for a boundary target.
- 019 (explorer): stable control identity across relabelling, history policy, outline modes.
- `Language.md` view declarations: add the remedy wording for a reused neighbor ID. `DESIGN.md` nested diagrams: record the persistent-outline focus rule if it survives testing. Neither file was edited here.

## Reopen when

Readers confuse Back with the path or ancestor selection (change names or placement and repeat); the outline is not found unaided; a real screen reader announces the path twice or not at all; the persistent-outline focus rule fails with assistive technology; label drift fires often on real documents; a real fixture needs a neighbor ID reused for an unrelated part; or 003 and 011 change the declaration rules.
