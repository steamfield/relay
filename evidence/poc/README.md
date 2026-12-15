# Phase 1 QA

**Awaiting owner review.** Open [the local preview](http://127.0.0.1:4317) or [watch the walkthrough](walkthrough.mp4). The [demo guide](../../proof/poc/README.md) includes an additional copyable example.

From a clean checkout of `poc-phase-1` with Node 24 run `cd proof/poc && npm ci && npm start`. Everything needed at runtime is in this repository and the locked npm dependencies. No sibling project or research install is required.

## What ran

The clean QA checkout of code revision `280dd7c` passed all 63 tests with Node 24.21.0 and headless Chromium 153.0.8010.12 on macOS. The tag also includes the handoff. The live QA URL passed separate checks for the three examples. The 1120 × 800 recording uses real playback and a click into Payments at 314 ms. The stills and recording were made after the layout fixes and before the final example-loading race fix. The latter changes button availability only while examples load.

| Observed | Desktop, 1120 × 800 | Phone, 360 × 640 |
| --- | --- | --- |
| Held, all five parts | [1019 × 378](held-1120.png), minimum 12 px | [328 × 812](held-360.png), minimum 13 px |
| Plain graph | [1019 × 216](plain-1120.png), names 15 px | [328 × 444](plain-360.png), names 15 px |
| Inside Payments | [1019 × 97](inside-1120.png), minimum 12 px | [328 × 368](inside-360.png), minimum 12 px |

Sizes are the generated SVG in CSS pixels. The linked full-page captures also include the editor below the fold. Browser checks measured text after transforms, containment, text intersections, horizontal overflow and stable node placement. Layout tests checked terminal positions and distinct ports, including a reversed board list. Additional manual layout checks covered 288, 720, 960 and 1120 px columns.

## Walkthrough results

- The plain input comes from [the research graph](../../experiments/008/foreman.mmd). Adding `board --> docs[Documentation]` produced a fourth outgoing link with no layout edits. No static player appeared.
- [Foreman B](../../Scenarios.md#b-foreman-holds-one-question) starts on Held. Three simultaneous departures were visible at 3550 ms. At 7100 ms the worker and board row switched to Waiting. The second delivery completed at 7800. At 11600 the board showed Answer received while the worker waited. At 12300 that worker resumed. The live run reached Replay at 14900. Renaming the worker to “Analytics processing team” updated the plate, board and edited caption.
- The [first two Shop fences](../../Examples/shop.md) produced two interior parts and two outside neighbors. At 350 ms the test opened Payments during playback, advanced the frame queue inside, returned to the identical paused position and continued. The charge remained in flight at 699 ms and arrived once at 700. The later timeout and three-hop retry settled in order.
- An unknown target replaced the illustration with a source repair. Editing during compilation invalidated the older response. Restoring the target restored playback. A fresh Browser → API → Orders story rendered at both widths. Pasted prose stays in the editor and is never executed.
- Negative controls included a delayed state transition, a lost boundary, a displaced port, overlapping boxes, a stale row, a reversed packet, a retained animation callback, starting at the poster, accepting stale results and allowing a foreign Host. The affected tests failed. All deliberate changes were restored.

## Design assessment

At desktop width the plain graph uses more of the column and gives each outgoing route its own origin, making it easier to trace the three destinations than in [stock Mermaid](../../experiments/008/captures/foreman.mermaid.1120.png) or [Beautiful Mermaid](../../experiments/008/captures/foreman.beautiful.1120.png). The change is clearest on a phone. Both [stock](../../experiments/008/captures/foreman.mermaid.360.png) and [Beautiful](../../experiments/008/captures/foreman.beautiful.360.png) scale down the horizontal graph. Relay stacks full-size names and routes around siblings. That costs vertical space.

The held state preserves the [Foreman reference](../../Problem-statement.md#foreman-at-revision-3a0f6ed) behavior of fixed worker positions, inspectable steps and a returning answer. The board and waiting worker share Switchboard’s amber cue. The [phone mock](../../mocks/screenshots/languages/foreman-held-switchboard-360.png) fits the active exchange by omitting two worker cards. The proof keeps all peers, so the whole story takes more than one phone screen. Sticky transport and delivery controls keep the current endpoints available during scrolling. Judge that tradeoff and the plain graph’s visual improvement during QA.

Only the proof subset is exercised. Large or dense graphs can fail layout, drafts disappear on reload, and there is one static child level. No user study, cross-browser assurance, full reference comparison, publication or editor integration is claimed. The remaining RFCs await the [owner decision](../../Plans/Proof-of-concept.md#stop-for-a-product-decision).
