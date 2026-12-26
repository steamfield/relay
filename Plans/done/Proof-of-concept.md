# Working proof of concept

[Project tracker](../tracker.md#working-proof-of-concept) · [Full product plan](../README.md) · [Technical schedule](../../RFCs/README.md#scheduling)

**Stop after one local page lets the product owner paste Markdown, inspect a generated illustration, follow an exchange, open a subsystem, return and change the source.** The decision is whether the experience is worth taking through the rest of the plan. Completing whole RFCs in sequence would postpone the first usable paste experience until 022. The four tasks below bring it forward.

The numbered RFCs describe full research, production and release obligations. This milestone borrows narrowly defined behavior from across the plan. No production package or complete app is required. The prior technical spikes supply starting points. Neither formal reader sessions nor completion of 009 is required to see the demo.

## Demo the owner can run

Start from a clean local launch. Show the source and the preview. Allow a single Render action. At phone width let the preview use the whole article column. Use one browser and one theme. Compare at the same effective size as the references.

| Action | What must be visible |
| --- | --- |
| Paste the plain [Foreman graph](https://github.com/steamfield/relay/blob/research-archive/experiments/008/foreman.mmd) in a Mermaid fence. | Five parts, four connected routes and zero playback controls. Compare with the same graph in [stock Mermaid](https://github.com/steamfield/relay/blob/research-archive/experiments/008/captures/foreman.mermaid.1120.png) and [Beautiful Mermaid](https://github.com/steamfield/relay/blob/research-archive/experiments/008/captures/foreman.beautiful.1120.png). Identify a concrete improvement in type, spacing or tracing a path. |
| Paste the [annotated Foreman fence](../../Scenarios.md#b-foreman-holds-one-question). | The generated poster shows site-commands waiting and two peers running. Play from start, pause mid-hop, inspect Held, then Resume. The board and worker agree. The worker resumes only when the answer reaches it. |
| Change the displayed worker name and the matching caption. Render again. | The worker, board row and caption update. A longer name stays readable. Add a fourth leaf to the plain graph and verify that its new route is placed automatically. No code or coordinate change. |
| Paste just the first two fences of [Shop](../../Examples/shop.md) together. | One root and one interior. While a charge travels, open Payments from the diagram. See the Charge API, Retries and the two outside neighbors. Back returns to the same paused charge. Continue finishes it once. A small path and Back suffice. |
| Break a send target, repair it and render again. | A helpful source error replaces the invalid preview. The source stays editable. Repair restores playback with no duplicate controls. |

Use unmodified source fixtures as the initial input. Derive plain and edited variants in memory. An example picker can fill the source field but cannot select a drawing, timing table or layout. Accept pasted inputs within the demonstrated subset, including a fresh variation chosen during review.

## Build order

Keep the work together under `proof/poc/`. Give the owner one documented launch command from a clean checkout after dependency installation. Keep source local, escape pasted labels and prose, and treat raw HTML as text. No network service is required. A local Node compiler and browser playback are sufficient.

| Work | Requires | Deliverable and stopping point |
| --- | --- | --- |
| POC-1 · Compile | Completed spikes | Use one [fence adapter](https://github.com/steamfield/relay/blob/research-archive/experiments/005/adapter.mjs) and the [scanner](https://github.com/steamfield/relay/blob/research-archive/experiments/003/scanner.mjs). Accept one top-level fence or one adjacent parent and child. Derive the graph, state changes, ordered phases, step times and view relationship from the input. Produce a source error for unsupported or invalid input. |
| POC-2 · Preview | Completed spikes | In parallel, build one paste field, Render action, article preview, error area and desktop/phone width switch. Use a sample result only until POC-3 connects it. A new render replaces the old one. No routing, accounts, file manager or separate editor app. |
| POC-3 · Draw and play | POC-1 | Apply [measured type](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md) and [ELK](https://github.com/steamfield/relay/blob/research-archive/evidence/001/README.md) to generate SVG. Reserve changing text and rows before routing. Drive the drawn routes with the [playback sampler](https://github.com/steamfield/relay/blob/research-archive/experiments/004/sample.mjs) and a real clock. Include play, pause, continue and step selection. Keep positions stable. |
| POC-4 · Connect and demonstrate | POC-2, POC-3 | Wire the real compiler and player to the page. Add one level of drill-in and Back using [per-view checkpoints](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md). Dispose the previous clock before replacement. Exercise the walkthrough at both widths, then stop for review. |

Use a single in-memory result between compiler and page. Stop unsupported multi-root documents with an explicit diagnostic instead of silently choosing one root. The page sends Markdown and preview width. A successful result carries generated geometry, story timing and any child relationship. A failure carries a source location and repair. Discard stale responses if the author changes the input during compilation. Keep this private to the proof. Retain useful fixtures and tests for later RFCs. Reuse implementation only after the foundation review.

## Where the line falls across all 29 RFCs

| RFCs | Needed for this checkpoint | What remains after the decision |
| --- | --- | --- |
| 001–007 | Reuse layout, type, parsing, clock, Markdown and navigation findings. The editor spike already informs the later host choice. | Preserve recorded limits. No additional editor work for the demo. |
| 008–010 | Use the available comparison captures and relevant timing checks. | Participant work, full integrated proof including rr, billing and the 23-part platform, design review, package choices, CI and frozen contracts. |
| 011–014 | Only the parsing, timing, measurement and two-fence resolution used in the walkthrough. | Complete grammar, limits, all layout variants, complex documents, sibling recovery and source-preserving edits. |
| 015–016 | In-memory scene and generated SVG in one local page. | Versioned payloads, hostile-input validation across hosts, public compiler, standalone export and server rendering. |
| 017–019 | Playback controls, one article region, one clickable child and exact Back. | Full player lifecycle, remark publishing, persistent outline, sibling jumps, deep navigation and print fallback. |
| 020–023 | A thin reader and paste surface from 020 and 022. | Embeddable reader API, file-based Read view, complete Playground, export, revision handling and installed VS Code extension. |
| 024–029 | No work required. | Candidate assembly, independent assurance, pilot, distribution and optional hosts. |

## Stop for a product decision

Record the build, launch command, source variants, actual widths, short capture and open issues in `evidence/poc/README.md`. Keep the running page available for hands-on review. In the [tracker](../tracker.md#working-proof-of-concept), mark the milestone **Awaiting review**. No next phase starts automatically.

- **Design.** Review plain and animated output at a 1120 px viewport and a 360 × 640 viewport with a 328 px article slot. Keep meaningful type at least 12 rendered CSS px. No clipped labels, route collisions or sideways scrolling. The plain result must look materially better than stock Mermaid at both widths. Use the [phone baseline](https://github.com/steamfield/relay/blob/research-archive/experiments/008/captures/foreman.mermaid.360.png) at its recorded size. Compare the held state and motion to the [Foreman reference](../../Problem-statement.md#foreman-at-revision-3a0f6ed) and [Switchboard phone target](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/languages/foreman-held-switchboard-360.png). Record where the result meets or misses the [quality floor](../../Quality-bar.md#reference-floor).
- **Behavior.** Verify Foreman at 7100, 7800, 11600 and 12300 ms. In an automated check, leave Shop at 350 ms, return to the halfway frame paused and observe a single arrival at 700 ms after Continue. The live walkthrough uses ordinary controls. No reviewer has to click at a precise millisecond.
- **Generality.** Watch the changed label and extra leaf recompile from source. A hand-positioned example, embedded mock SVG, hard-coded story or loss of facts on mobile fails this checkpoint.

| Owner decision | Next action |
| --- | --- |
| Proceed | Record the decision and open the remaining [008 study](../../RFCs/008-readers.md) and [009 integration work](../../RFCs/009-proof.md). Reuse matching evidence by digest. Both still have to pass before 010. |
| Revise | Name the failed observation and responsible proof task. Change the reusable rule, then repeat the affected demo and regression checks. |
| Stop | Save the evidence and park the remaining plan. |

This review decides whether to invest further. It cannot certify the full rr and Foreman comparison, reader comprehension, accessibility, large-system layout or host compatibility. Those remain required for v1.
