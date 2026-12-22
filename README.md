# Relay

A JavaScript library in development for system diagrams in Markdown. An ordinary flowchart should look ready for a landing page. Optional comments describe how the system behaves over time. The reader can inspect a specific outcome without watching the full sequence.

**Status** · Release candidate frozen, 22 December 2026. Relay is the working name. Switchboard is the [selected direction](mocks/README.md).

[Playground](http://localhost:4322/relay/#playground) · [Read](http://localhost:4322/relay/#read) · [Embedded example](http://localhost:4322/relay/embed.html) · [VS Code extension](evidence/023/relay-diagrams-0.1.0.vsix) · [QA guide](evidence/020/README.md)

### Phase 5 · Reader and apps

Run `npm ci` with Node 24 or newer, then `npm start`. In Playground select **Paid**, then open **Payments**. In Read inspect the receipt article, edit the Mailer diagram and download the revised file. Install the local VSIX in VS Code and run **Relay: Open Side Preview** on [Shop](Examples/shop.md).

The [delivery record](Plans/hosts.md) covers 020–023. The working tree passes 236 tests, the bundle checks and the packed consumer test. The [Phase 4 interactive preview](evidence/017/README.md) remains available with `npm run start:interactive` on port 4321. The [Phase 3 gallery](evidence/016/README.md) can use that port separately with `npm run start:static`.

**Current** · [Candidate 516076b44fe0](evidence/024/README.md) is frozen across the library, site, app and VSIX. Next, run [quality and accessibility checks](RFCs/025-assurance.md) and the [participant pilot](RFCs/026-pilot.md) against that revision. Resolve any failures before [distribution and rollback rehearsal](RFCs/027-release.md). Obsidian and VitePress are optional after v1.

### Integrated feasibility preview

[Try the zoom](http://localhost:4319/#platform) · [Play a single step](http://localhost:4319/#shop) · [Motion recording](evidence/009/motion.mp4) · [Five-minute demo](proof/009/README.md) · [Recording](evidence/009/walkthrough.mp4) · [Comparisons and checks](evidence/009/README.md)

**Phase 2.1** · Refresh the preview. In Platform, open Orders, then Payment client, then Back twice. The whole map should zoom toward each destination. In Shop, select Paid, watch all three deliveries and try interrupting a replay with Charge. See the [motion checks](proof/009/README.md#phase-21-motion-checks).

**Phase 2 baseline.** The local branch `deliver/feasibility` contains the Phase 2 checkpoint `poc-phase-2`. Open [Platform](http://127.0.0.1:4319/#platform) to trace a request down two levels. Use [Shop](http://127.0.0.1:4319/#shop) to see what happens to a transfer while you explore a different view.

| Work | Result | Remaining decision |
| --- | --- | --- |
| Generate and play the full examples | [Editable proof](proof/009/README.md) with independent view histories and four widths | Review phone travel, crossing clarity, state and visual hierarchy against [the originals](evidence/009/references/README.md) |
| Prepare the reader comparison | [18 presentation checks](evidence/008/study/README.md) across three stories, three modes and two widths | Collect reader, author and navigation observations |
| Confirm provisional foundation decisions | [Technical recommendations](evidence/009/README.md#recommended-boundaries) | Complete 008 and 009 before accepting 010 |

**Proceed recorded on 15 December 2026.** The owner approved starting Phase 3 after reviewing the zoom revision. The owner subsequently approved Phase 4 to restore the interactive experience. After the Phase 4 checkpoint commit `1372253`, the owner approved Phase 5. This covers implementation through 023 while 008 and 009 remain open. It does not supply participant results or final design acceptance.

#### Phase 1 links

[Open the revised preview](http://127.0.0.1:4318) · [Original QA preview](http://127.0.0.1:4317) · [Demo instructions and extra example](proof/poc/README.md) · [Motion review](evidence/poc/motion/README.md)

## Working proof of concept

**Proceed recorded on 15 December 2026.** The owner requested Phase 2 after reviewing the Phase 1 direction. The original [walkthrough](Plans/Proof-of-concept.md#stop-for-a-product-decision) is tagged `poc-phase-1` on `deliver/poc`. The [motion refinement](evidence/poc/motion/README.md) at `bb64d2d` is the starting point for integration.

| Task | Requires | State | Owner | Result |
| --- | --- | --- | --- | --- |
| POC-1 · Compile pasted Markdown | Completed spikes | Done | Astra | [Compiler and story checks](evidence/poc/README.md#walkthrough-results) |
| POC-2 · Local preview | Completed spikes | Done | Astra | [Editable examples and two widths](proof/poc/README.md) |
| POC-3 · Generate and animate SVG | POC-1 | Done | Astra | [Measured layouts and playback](evidence/poc/README.md#what-ran) |
| POC-4 · Join and review | POC-2, POC-3 | Done | Owner | [Hands-on walkthrough](proof/poc/README.md#five-minute-qa) |

### What follows a proceed decision

| Milestone | Execution scope | Result |
| --- | --- | --- |
| Confirm feasibility | Finish 008 and 009, then accept 010 | Verified study, actual rr and Foreman comparisons, [platform and interiors](Examples/platform.md), foundation decisions |
| Build the library | 011–016, then 017 and 018 in parallel | Production static output, interactive player and Markdown publication |
| Build the reading and authoring products | 019 after 014 and 017, then 020 once 018 and 019 join. Run 021–023 together. | Nested explorer, shared reader, Read, Playground and VS Code |
| Verify and hand off | 024, then 025 and 026 in parallel, then 027 | One candidate with release evidence and rollback instructions |
| Evaluate other hosts | 028 and 029 independently after 027 | Optional Obsidian and VitePress decisions |

See the [independent review of all 29 RFCs](RFCs/Review.md) for the findings, corrections and remaining decisions.

## Project tracker

The [design handoff](Plans/01-design/01-claude-mocks.md) is complete. The [proof of concept](#working-proof-of-concept) is the first deliverable of [product Plan 02](Plans/02-static/02-feasibility.md). The numbered RFCs below track their full obligations. The demo does not close any of them. Each RFC links back to its product acceptance criteria. See the [dependency graphs and module agreements](RFCs/README.md) for parallel assignments.

**Read each row by its direct prerequisites.** Rank gives the earliest execution order. After the product owner chooses Proceed, a row can start when its listed RFCs are Done and external inputs are available. The project checkpoint applies even to otherwise independent work. None means no prior RFC. IDs remain stable when the schedule changes.

Use Ready, Active, Waiting, Blocked, Done or Later. Awaiting review means implementation is ready for QA with acceptance still open. The owner approvals above cover implementation through 023. Review Phase 5 before starting 024. Claim a ready row by replacing Unassigned with the owner and changing its state to Active. On a blocker, name the missing input in the final column. On completion link the [evidence record](RFCs/README.md#closing-an-rfc) there and release any newly ready rows. This README owns current status.

### Research and integrated proof

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | [001 · Compare layout and routing engines](RFCs/001-layout.md) | None | Done | Opus 5.5 + Astra | [ELK for the proof](evidence/001/README.md) · Geometry still needs review |
| 1 | [002 · Measure type and component geometry](RFCs/002-type.md) | None | Done | Sonnet 5.5 + Astra | [System metrics and ELK rerun](evidence/002/README.md#layout-retest) · Visual approval pending |
| 1 | [003 · Test the source language and parser](RFCs/003-grammar.md) | None | Done | Sol 6.2 + Astra | [Bounded scanner and ID rules](evidence/003/README.md) · Sessions in 008 |
| 1 | [004 · Prove playback and payload costs](RFCs/004-time.md) | None | Done | Sol 6.2 + Astra | [Guarded playback gate and step checkpoints](evidence/004/README.md) |
| 1 | [005 · Test Markdown selection and offsets](RFCs/005-markdown.md) | None | Done | Terra 6.1 + Astra | [Shared records and verified token ranges](evidence/005/README.md) |
| 1 | [006 · Prove VS Code coexistence](RFCs/006-editor.md) | None | Done | Sol 6.2 | [Dedicated side preview](evidence/006/README.md) · Desktop ownership test |
| 1 | [007 · Test nested navigation and return](RFCs/007-navigation.md) | None | Done | Sonnet 5.5 + Astra | [Visit history, focus and checkpoint retest](evidence/007/README.md) · Sessions in 008 |
| 1 | [008 · Compare comprehension and reuse](RFCs/008-readers.md) | None | Blocked | Terra 6.1 + Astra | [Matched comparisons](evidence/008/README.md) · [18 study conditions verified](evidence/008/study/README.md) · Participant sessions outstanding |
| 2 | [009 · Generate Switchboard from Markdown](RFCs/009-proof.md) | 001, 002, 003, 004, 005, 007 | Active | Astra + owner | [Generated comparisons](evidence/009/README.md) · Awaiting visual review, device and fidelity checks |

### Foundation and static output

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 3 | [010 · Record decisions and set up the project](RFCs/010-foundation.md) | 006, 008, 009 | Active | Astra | [Foundation and clean install](evidence/010/README.md) · 008 and 009 still open |
| 4 | [011 · Parse graphs and Relay commands](RFCs/011-source.md) | 010 | Awaiting review | Astra | [Graph and command checks](evidence/011/README.md) · Two Mermaid versions |
| 4 | [012 · Compile time, state and transcripts](RFCs/012-story.md) | 010 | Awaiting review | Astra | [Seek and transcript checks](evidence/012/README.md) · Boundary and replay results |
| 4 | [013 · Place components and route connections](RFCs/013-geometry.md) | 010 | Active | Astra | [Geometry and label checks](evidence/013/README.md) · Device and routing review pending |
| 4 | [014 · Resolve Markdown blocks and view trees](RFCs/014-documents.md) | 010 | Awaiting review | Astra | [Document resolution](evidence/014/README.md) · Two hosts and range checks |
| 4 | [015 · Validate and serialize prepared scenes](RFCs/015-payload.md) | 010 | Awaiting review | Astra | [Scene and view index codecs](evidence/015/README.md) · Rejection and browser results |
| 5 | [016 · Ship the static compiler and SVG renderer](RFCs/016-render.md) | 011, 012, 013, 015 | Awaiting review | Astra | [Static gallery](evidence/016/README.md) · Visual review pending |

### Interaction, publishing and apps

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 6 | [017 · Add playback and step inspection](RFCs/017-player.md) | 016 | Awaiting review | Astra | [Playback, zoom walkthrough and QA guide](evidence/017/README.md) |
| 6 | [018 · Build documents and publish through remark](RFCs/018-publish.md) | 014, 016 | Awaiting review | Astra | [Publication, validation and agent diagnostics](evidence/018/README.md) |
| 7 | [019 · Navigate connected diagrams](RFCs/019-explorer.md) | 014, 017 | Awaiting review | Astra | [Navigation, interruption and phone traces](evidence/019/README.md) |
| 8 | [020 · Expose the embeddable Markdown reader](RFCs/020-reader.md) | 018, 019 | Awaiting review | Astra | [Embedded reader, revision races and limits](evidence/020/README.md) |
| 9 | [021 · Build the browser Read view](RFCs/021-read.md) | 020 | Awaiting review | Astra | [Local documents and editing](evidence/021/README.md) |
| 9 | [022 · Build Playground and export](RFCs/022-playground.md) | 020 | Awaiting review | Astra | [Live editing, repair and export](evidence/022/README.md) |
| 9 | [023 · Package the VS Code extension](RFCs/023-vscode.md) | 020 | Awaiting review | Astra | [Packaged build and desktop profiles](evidence/023/README.md) |

### Release candidate and acceptance

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 10 | [024 · Integrate and freeze a release candidate](RFCs/024-candidate.md) | 021, 022, 023 | Done | Claude | [Frozen candidate 516076b44fe0](evidence/024/README.md) |
| 11 | [025 · Verify quality, accessibility and cost](RFCs/025-assurance.md) | 024 | Waiting | Unassigned | Browser, visual, privacy and performance record |
| 11 | [026 · Run the product acceptance pilot](RFCs/026-pilot.md) | 024 | Waiting | Unassigned | R1 through R6 results on frozen artifacts |
| 12 | [027 · Prepare distribution and rollback](RFCs/027-release.md) | 025, 026 | Waiting | Unassigned | Verified packages, guides and rollback rehearsal |

### Optional follow-up after v1

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 13 | [028 · Evaluate Obsidian Reading View](RFCs/028-obsidian.md) | 027 | Later | Unassigned | Post-v1 support decision for notes |
| 13 | [029 · Evaluate VitePress and markdown-it](RFCs/029-vitepress.md) | 027 | Later | Unassigned | Post-v1 support decision for sites |
| – | [030 · Landing page](RFCs/030-landing.md) | 019, 020 | Draft | Unassigned | One page where every demonstration is Relay running live |

## Product and design references

The custom rr and Foreman diagrams set the minimum design and UX quality. The [release criteria](Quality-bar.md) require a substantial improvement over the default Mermaid experience.

| If you need to know… | Read |
| --- | --- |
| Why a new library might be worth building | [Problem statement and research](Problem-statement.md) |
| What the author and reader can do | [Product requirements](Product.md) |
| How a component opens into its own system diagram | [Nested diagram requirements](specs/2026-12-14-nested-diagrams.md) and [shop example](Examples/shop.md) |
| Where to open, paste, edit and publish Markdown | [Reader, Playground and VS Code](Apps.md) |
| What each host must preserve | [Mixed Markdown example](Examples/relay-walkthrough.md) |
| What to type in a Markdown fence | [Language contract](Language.md) |
| What the reference diagrams must show | [Complete source examples and expected outcomes](Scenarios.md) |
| How the library should look and behave | [Design system](DESIGN.md) |
| How to judge the result | [Quality bar](Quality-bar.md) |
| How the compiler, layout and player fit | [Architecture](Architecture.md) |
| Product milestones and RFC mapping | [Numbered plans](Plans/README.md) |

## Technical decisions from the spikes

| Area | Start with | What could change the decision |
| --- | --- | --- |
| Composition | [ELK Layered](evidence/001/README.md) with Relay assigning ports and checking whole layouts. Use [system text measurements](evidence/002/README.md#layout-retest) with a 1 px allowance per line. | A custom router proves necessary, system type misses the visual floor, or phone stories lose labels or context. Compare Atkinson at the same size. |
| Source | A [bounded scanner](evidence/003/README.md) checked against two Mermaid versions. Let each host parse Markdown and [verify source ranges](evidence/005/README.md) before edits. | An accepted graph loses meaning, authors repeatedly need help, or edits cannot preserve surrounding Markdown. |
| Playback and interiors | [Step checkpoints with timed changes](evidence/004/README.md#scale-retest), a guarded playback controller and [one history per figure](evidence/007/README.md#motion-preference-retest). | Real SVG misses frame budgets, an arrival repeats, or readers lose their place returning to a parent. |
| Hosts | One reader for local Markdown, Playground and the [dedicated VS Code preview](evidence/006/README.md). Precompile published articles with remark. | A packaged extension cannot work offline, preserve ordinary Mermaid or restore source positions. |
| Reuse | Compare the generated result against the [matched alternatives](evidence/008/README.md). | An existing tool meets the design, comprehension, accessibility and integration requirements with less custom work. |

## Evidence so far

The research uses the local landing-page sources and the linked external documentation. For the checked graph fixtures including the platform and shop, Mermaid 11.16.1 and 12.4.1 parsed the underlying graphs with and without the proposed comments. This compatibility check covers only graph structure. The plans still need to establish visual quality, responsive layout, author effort and reader comprehension. The [static package](evidence/010/README.md) has no runtime imports from the experiments. The [player and explorer](evidence/017/README.md) consume prepared scenes without the graph compiler.
