# Plan: Relay proof of concept

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.codex/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-14. Timebox: none. Phase 1 branch: deliver/poc. Landing branch: deliver/feasibility.
Gate: `cd proof/009 && npm run verify`. Phase 1 regression gate: `cd proof/poc && npm test`. Filtered tests: `node --test test/NAME.test.mjs`. Typecheck: `npm run check` (ES modules, syntax check).
Runner: plain commands, isolated loopback ports.
Worktree setup: `cd proof/009 && npm ci`.

## Spec

Deliver [the owner walkthrough](Proof-of-concept.md) and stop for QA on a tagged local branch. The parent owns preview, clock, connection, browser tests and evidence. Independent builders work against the private scene contract before integration. Phase 1 uses one Chromium theme. Phase 2 adds the integrated proof and separate study presentation. Stop before production packages or RFC 010.

Accept LR rectangular DAGs, standard links with optional labels, optional steps with send/state, rows, worker/client kinds, subtitles, summaries, one named parent and its static child. Reject unsupported input explicitly. Failures carry a 1-based Markdown location, message and repair. Treat all input as text. Replace any previous preview on Render. Ignore superseded requests including after edits. No network beyond loopback.

## Contracts

All new runtime files under proof/poc. ES modules. No fixture IDs or hardcoded example positions. Read contract.mjs for shapes. Use examples.mjs to read canonical sources and fixture.mjs for independent scene inputs.

    compile.mjs      parse Markdown, resolve parent and child
    timeline.mjs     lower scanner phases to sample() format
    layout.mjs       async ELK placement for the article width
    measure.mjs      reserve text, states and board rows
    routes.mjs       port placement and obstacle routing
    public/draw.mjs  mount SVG and project sample frames
    public/plates.mjs component glyphs and facts
    public/links.mjs route drawing, transfer direction and packets
    public/ink.css   Switchboard illustration tokens
    server.mjs       HTTP wiring
    request.mjs      validate and compile one local request
    public/index.html, public/page.css    preview shell
    public/app.mjs   revision and width selection
    public/view.mjs  parent and child navigation
    public/controls.mjs  step, seek and individual delivery controls
    public/clock.mjs playback time and disposal

## Phases

### Phase 1: Paste, inspect and play (MVP)
Scaffold: 5dcad9e1b57e3df6b60e8246e999919efb70aa35
Tag: poc-phase-1

Demo: `cd proof/poc && npm start` then use the example menu, Render, step, pause and open Payments.

Test cases
- Foreman from real Markdown, atomic state changes at 7100/7800/11600/12300, three parallel sends, reverse direction, 14900 end. Edited name and caption, extra leaf. Shop root/child, outside neighbors, 350 ms pause and a single 700 ms arrival.
- Empty and malformed source, unknown target and repair, unclosed or multiple roots, wrong type, bad child. No HTML execution. Keep source intact.
- 328 and desktop slots, measured long names, ordered ports and peers, no box/edge collisions. Static and story use generated geometry.
- Real browser at 1120 and 360x640. Static has no controls. Poster, Play, Pause, Continue, step inspection, motion updates, Back, invalid then repaired, delayed requests and replacement teardown.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | proof/poc/compile.mjs, proof/poc/timeline.mjs, proof/poc/test/compile-regressions.test.mjs | contract, scanner, adapter | proof/poc/test/compile.test.mjs | astra | merged | deliver/poc-1a | story and errors verified |
| b | M | proof/poc/layout.mjs, proof/poc/measure.mjs, proof/poc/routes.mjs, proof/poc/test/layout-regressions.test.mjs | contract, DESIGN, 002 | proof/poc/test/layout.test.mjs | astra | merged | deliver/poc-1b | measured geometry passes |
| c | M | proof/poc/public/draw.mjs, proof/poc/public/plates.mjs, proof/poc/public/links.mjs, proof/poc/public/ink.css, proof/poc/test/draw-regressions.test.mjs | contract, DESIGN, Switchboard | proof/poc/test/draw.test.mjs | astra | merged | deliver/poc-1c | SVG and updates pass |

#### Lane a brief

Implement compile(source) via 005 fence adapter and 003 scanner with timeline checkpoints and 004 sample-compatible transfers, no geometry dependency. Validate selected subset and all view and unsupported cases at compile. Test all error paths above, CRLF and prototype-sensitive identifiers. Mutate arrival time and drop a boundary. Run compile tests and syntax checks. No renderer or app changes.

#### Lane b brief

Implement layout(view,width) with ELK layered and 002 conservative type envelope, routing static, board, nested and narrow cases by topology. Reserve every changing label, detail, row and status. Keep authored order, align ports and leave arrow space, no collisions. Reject unsupported widths or unfit geometry with a diagnostic. Mutate a port and overlap two boxes. Run layout tests and syntax checks. No drawing.

#### Lane c brief

Implement draw(container,view,open) and frame updates with real SVG, measured text, role glyphs, nested affordance, accessible activation, directional animated routes and board rows. Follow Switchboard and DESIGN, show every status and detail. Plain graphs get no invented roles. Never interpolate HTML. Mutate waiting state and travel direction. Run draw tests and syntax checks. No playback controls or timing logic.

### Phase 2: Integrated feasibility preview
Depends on: 1
Scaffold: 62dd8ad666ea76b0089f9ba962bd38b93b6375c4
Tag: poc-phase-2

Demo: `cd proof/009 && npm ci && npm start`. Preserve the original preview. Deliver the machine-verifiable portion of RFCs 008 and 009 for QA. Human results, visual sign-off and RFC 010 stay gated. The reviewed scope is in RFCs/Review.md.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | proof/009/source/, proof/009/test/source.test.mjs | contract, 003, 005 | proof/009/test/seams.test.mjs | astra | merged | deliver/feasibility-2a | isolation, timing, partial failures |
| b | M | proof/009/geometry/, proof/009/test/geometry.test.mjs | contract, 001, 002 | proof/009/test/seams.test.mjs | astra | merged | deliver/feasibility-2b | measured canonical layouts |
| c | M | experiments/008/study/, evidence/008/study/ | protocol, Scenarios | study checks | astra | merged | deliver/feasibility-2c | reproducible treatment comparison |

#### Lane a brief

Implement source/document.mjs and separate story, graph, grouping and diagnostics modules per proof/009/contract.mjs. Exercise all canonical sources, ownership, invalid metadata, two root orders, repeated roots, partial and strict damaged child, damaged declaration, marker and compatibility modes, edits and stale source, UTF-16 ranges. Mutate boundary identity or timing. Keep all diagnostics source-positioned.

#### Lane b brief

Implement geometry/layout.mjs and measured sizing, groups, routing and scoring modules per contract. Exercise all canonical views at 1088,688,328,288 using independent scanner inputs. Include headings, board, groups, branch labels, retry cycle, lock and worker order, phone interiors. Test no lost edges or target hits and mutate geometry. No renderer or source dependency.

#### Lane c brief

Build the isolated 18-condition study, canonical stories, keyboard and pointer, responsive still/manual/playback, reproducible URLs, digest verification, evidence and negative control per experiments/008/protocol.md. No sessions or contact.

The parent owns the shell, prepared widths, SVG, navigation, player, tests and QA record. Keep the app local, reject malformed requests, preserve working roots after a child fails and never evaluate source as HTML. Test independent players, reflow without HTTP, first charge at 350/700 ms, checkpoints, labels, playback and errors. Use the same shared checkout and file isolation as Phase 1.

## Log

The initial project folder has no Git history. Preserve a local main baseline. Use Astra for all lanes and reviews. Native agents share the project checkout. Isolate writes by file and land each lane using a dedicated Git index based on the scaffold.

Accepted plain plate titles centered vertically, full peer stacks on phones, a paused cursor after resizing and 1-based diagnostics. The editor keeps separate unsaved drafts in the tab. Added a scrubber and individual delivery selection for hands-on timing checks.

## Review dispositions

- The reversed-row case moved the workers into row order in the measured run. The predicted crossing did not occur. Fixed the order change by reserving row alignment for monotone ports. The new test checks both placement and nonintersecting runs.
- Mapped link layout failures to the original label in either fence and general layout failures to that view’s header. Positions stay on the server.
- Drove Play from the poster with a frame queue. Tested the first packet, visibility of the 100 ms cap, cancellation on entry and replacement, time spent inside, Back and exactly one arrival. Removing cancellation alone leaves a disposed callback guarded, so the test also checks for queued work before advancing.
- Bounded delayed render tests by the actual Playwright request, release on cleanup and wait for that response. Added a foreign Host check independent of Origin.
- Handled the late example failure separately so an author can still use a manual render. Moved narrow playback above the diagram to leave the whole drawing visible in page captures.

The fix review confirmed the seven changes. We also disabled example selection until the response resolves, kept an early edit separate from Foreman, and made the startup test wait for the actual examples request. The [QA handoff](https://github.com/steamfield/relay/blob/research-archive/evidence/poc/README.md) records the clean build and remaining design questions.

## Follow-ups

Remaining product and RFC work stays gated on the owner decision.

## Critique decisions

Accepted all seven findings. Adapt only 005’s markdown-it branch locally for clean installs. Count all Mermaid fences, reject unrelated or nonadjacent children and unsupported syntax at original Markdown lines. Prose stays in the editor as inert text, markup in labels gets a scanner diagnostic. Use normalized distances and actual SVG path lengths. Test Shop retry, reversal and end at 10000 ms. Support chains, ordered fan-outs and the small Shop split/join. Other LR DAGs are best effort with a layout error on failure. Check independent ports, text bounds, rendered type and slot widths in Chromium.

## Review and follow-ups for the integrated preview

The owner's request to deliver Phase 2 records Proceed for the working demo. Start from the motion revision `bb64d2d`. Keep the earlier previews available. The [QA guide](https://github.com/steamfield/relay/blob/research-archive/proof/009/README.md) and [scorecard](https://github.com/steamfield/relay/blob/research-archive/evidence/009/README.md) describe this checkpoint.

- Source and geometry review found adjacency and NUL handling errors, imprecise child diagnostics, terminals beyond the face and secondary text outside decisions. Corrected these with tests against both hosts and measured geometry.
- Browser review found ambiguous reciprocal ownership, incorrect long reply text, missing locks, changes to an inspected delivery under reduced motion and a premature spoken location. Fixed and exercised mounted and hidden views.
- Design review found a clipped phone refusal, low contrast on waiting rows, indistinct component roles and a hidden route into Payments. Added the narrow shortcut and ensured the latest outcome stays visible. Earlier simultaneous results can require scrolling.
- Fix review confirmed the original corrections and found short active decisions, stale locks inside decisions and gateway hover contrast. Reproduced all three failures and restored green tests. Kept exact diamond attachment checks alongside 001's rectangle-only warnings.
- Keep 008 and 009 open for the recorded research and visual gaps. No participants were contacted. Stop for owner QA before further work.
