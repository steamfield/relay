# Product milestones

**Where things are.** The library, player, explorer, reader, apps and landing page are built. The [tracker](tracker.md) owns current status, and the [roadmap](roadmap.md) ranks what's left before Relay is marketed. The repository and the site are public. The npm package [isn't published yet](public-release.md#not-done-yet). Quality review and the pilot are still open.

| Delivery record | Covers | State |
| --- | --- | --- |
| [Static package](static.md) | RFCs 010 to 016 | Done |
| [Playback and explorer](interactive.md) | 017 to 019 | Done |
| [Reader and apps](hosts.md) | 020 to 023 | Done |
| [Release candidate](candidate.md) | 024 | Done |
| [Landing page](landing.md) | 030 | Done |
| [Authoring large systems](authoring.md) | 031 | Done |
| [Agent tools](agent-tools.md) | A command, Playground links, a skill and a local MCP server, with [briefs](agent-tools-briefs.md) to try them | Done, merged to local `main` 23 December 2026. Someone still has to try a link in chat apps and the server in Claude Desktop |
| [Hosted MCP server](agent-tools-hosted.md) | The same tools for chat apps, with nothing installed | Blocked on a domain and a host |
| [Public release](public-release.md) | The public repository, the site and the npm package | The repository and site are live. [Not done yet](public-release.md#not-done-yet): npm, the GitHub release and two Cloudflare settings |
| [Saved diagrams](saved-diagrams.md) | Accounts, projects, share links, published pages and embeds | Proposed 25 December 2026, then put off. The owner's decisions and the Cloudflare setup are still to do |
| [Mermaid foundation](mermaid-foundation.md) | 032, steps 1 to 3 as one delivery | Done |
| [Sequence diagrams and the whole flowchart syntax](mermaid-sequence-flowcharts.md) | 032, steps 4 and 5 as one delivery | Done |
| [Mermaid 13 and flowcharts](mermaid-flowcharts.md) | 032, foundation and full flowchart syntax | Done |
| [Sequence diagrams](sequence.md) | 032 | Done |
| [Colors people can set](theming.md) | 032 | Done |
| [State, ER and class diagrams, as lanes](mermaid-structure.md) | 032, step 6 as one delivery | Done, merged to local `main` 23 December 2026 |
| [State, ER and class diagrams](structure-diagrams.md) | 032 | Done, merged to local `main` 23 December 2026 |
| [Gantt charts, as lanes](mermaid-gantt.md) | 032, step 7 as one delivery | Done, merged to local `main` 23 December 2026 |
| [Gantt charts](gantt.md) | 032, with links from a task to the system it changes | Done, merged to local `main` 23 December 2026. Two people still have to try it |
| [Charts and other types](pictures.md) | 032, step 9, drawn by Mermaid | Done, merged to local `main` 24 December 2026, with [its lanes](mermaid-pictures.md) |
| [Clean architecture](clean-architecture.md) | Module boundaries, shared helpers, names and docs, after an audit | Done, merged to local `main` 26 December 2026 |

## The original product plan

[01](01-design/01-claude-mocks.md) records the Switchboard handoff. After a proceed decision, continue [02](02-static/02-feasibility.md) with [008](../RFCs/008-readers.md) and [009](../RFCs/009-proof.md). App requirements are in [Apps](../Apps.md). Steps 06a through 06e are required before release. Plan 09 covers follow-up hosts.

| Order | Work | Exit evidence | Requirements |
| --- | --- | --- | --- |
| 01 | [Switchboard handoff · selected](01-design/01-claude-mocks.md) | Reference pack, decisions and open tests | P0, P5, P8–P11 |
| 02 | [Working demo and owner review](Proof-of-concept.md), then [prove automatic layout and integration](02-static/02-feasibility.md) | Generated platform and interiors, routing comparison, author edits, study results and editor path | P0, P1, P2, P10, P11 |
| 03 | [Compile graph, views and story](02-static/03-source-and-story.md) | Deterministic scenes and a correct text explanation | P2, P3, P7, P11 |
| 04 | [Render the static diagram](02-static/04-layout-and-components.md) | Publishable plain graph and both reference posters, internal review | P0, P1, P5, P11 |
| 05 | [Add motion and inspection](03-motion/05-playback.md) | Three working stories with reliable pause, seek and teardown | P0, P3, P4, P5 |
| 06 | [Integrate Markdown and JS](03-motion/06-publishing.md) | Build adapter, JS consumer and shared fence rules | P2, P6, P7, P11 |
| 06a | [Read whole Markdown documents](03-motion/apps/06a-reader.md) | Embeddable reader and browser Read view | P5, P7, P8, P11 |
| 06b | [Paste, inspect and export](03-motion/apps/06b-playground.md) | Static web app, blind R1 and R2 author task | P7, P9, P11 |
| 06c | [Preview inside VS Code](03-motion/apps/06c-vscode.md) | Tested VSIX and R5 walkthrough | P8, P10, P11 |
| 06d | [Explore nested diagrams](03-motion/06d-nested-diagrams.md) | Shop → Payments → Retries and back, sibling jump and portable Markdown | P11, R6 |
| 06e | [Explain and repair invalid Markdown](03-motion/06e-validation.md) | One positioned result for authors, agents, builds and interactive hosts | P7 |
| 07 | [Review quality and comprehension](04-release/07-quality-review.md) | Real page comparison, R3 then unseen recovery tasks, accessibility evidence | P0 through P11 |
| 08 | [Package and hand off](04-release/08-package-and-handoff.md) | Library, web build, VSIX and clean installs | P6 through P11 |
| 09 | [Evaluate other hosts](04-release/09-other-hosts.md) | Post-v1 Obsidian and VitePress support decisions | Follow-up |

[Product](../Product.md) defines P0 through P11 and R1 through R6. The [quality bar](../Quality-bar.md) applies throughout. The [scenarios](../Scenarios.md) are the common examples for design, engineering and user research. Record a change in the owning specification before updating dependent examples.

## Engineering assignments

Use the [root tracker](tracker.md) for current work and the [engineering guide](../RFCs/README.md) for interfaces and parallel scheduling. Product numbers group outcomes. Their order describes the end-to-end acceptance walkthrough. After the owner review, technical RFC prerequisites determine which implementations can proceed together. The proof uses a private prototype of selected behaviors from 03–06d. Their full implementation and acceptance checks remain open. Earlier component exercises are rehearsals. Collect formal pilot evidence on the shared frozen candidate.

| Product plan | Technical RFCs |
| --- | --- |
| [01](01-design/01-claude-mocks.md) | Selected design. Inputs to [001](../RFCs/001-layout.md), [002](../RFCs/002-type.md), [007](../RFCs/007-navigation.md) and [008](../RFCs/008-readers.md). |
| [02](02-static/02-feasibility.md) | [001](../RFCs/001-layout.md), [002](../RFCs/002-type.md), [003](../RFCs/003-grammar.md), [004](../RFCs/004-time.md), [005](../RFCs/005-markdown.md), [006](../RFCs/006-editor.md), [007](../RFCs/007-navigation.md), [008](../RFCs/008-readers.md), [009](../RFCs/009-proof.md), [010](../RFCs/010-foundation.md) |
| [03](02-static/03-source-and-story.md) | [010](../RFCs/010-foundation.md), [011](../RFCs/011-source.md), [012](../RFCs/012-story.md), [016](../RFCs/016-render.md) |
| [04](02-static/04-layout-and-components.md) | [013](../RFCs/013-geometry.md), [015](../RFCs/015-payload.md), [016](../RFCs/016-render.md) |
| [05](03-motion/05-playback.md) | [015](../RFCs/015-payload.md), [017](../RFCs/017-player.md) |
| [06](03-motion/06-publishing.md) | [014](../RFCs/014-documents.md), [015](../RFCs/015-payload.md), [018](../RFCs/018-publish.md), [019](../RFCs/019-explorer.md), [020](../RFCs/020-reader.md), [024](../RFCs/024-candidate.md) |
| [06a](03-motion/apps/06a-reader.md) | [020](../RFCs/020-reader.md), [021](../RFCs/021-read.md), [024](../RFCs/024-candidate.md) |
| [06b](03-motion/apps/06b-playground.md) | [022](../RFCs/022-playground.md), [024](../RFCs/024-candidate.md), [026](../RFCs/026-pilot.md) |
| [06c](03-motion/apps/06c-vscode.md) | [006](../RFCs/006-editor.md), [023](../RFCs/023-vscode.md), [024](../RFCs/024-candidate.md), [026](../RFCs/026-pilot.md) |
| [06d](03-motion/06d-nested-diagrams.md) | [007](../RFCs/007-navigation.md), [014](../RFCs/014-documents.md), [019](../RFCs/019-explorer.md), [024](../RFCs/024-candidate.md), [026](../RFCs/026-pilot.md) |
| [06e](03-motion/06e-validation.md) | [018](../RFCs/018-publish.md), [020](../RFCs/020-reader.md), 021–023, [025](../RFCs/025-assurance.md) |
| [07](04-release/07-quality-review.md) | [024](../RFCs/024-candidate.md), [025](../RFCs/025-assurance.md), [026](../RFCs/026-pilot.md) |
| [08](04-release/08-package-and-handoff.md) | [024](../RFCs/024-candidate.md), [026](../RFCs/026-pilot.md), [027](../RFCs/027-release.md) |
| [09](04-release/09-other-hosts.md) | [028](../RFCs/028-obsidian.md), [029](../RFCs/029-vitepress.md) |

## Working agreement for future sessions

Read the previous exit evidence and the linked specification before starting. Follow the direct prerequisites in the tracker. Within each RFC, work through its checks in order. Verify behavior through public interfaces. For each new test, introduce the defect the test should catch, confirm it fails for the intended reason, then restore the implementation and run it again. Keep real examples in the suite. Do not approve a changed visual baseline without reviewing the affected state at both widths.

When finishing a step, record the artifact locations, checks and results, decisions made, remaining misses and next plan number. Leave unverified items open. If progress stops at a quality review, fix the reusable component or rule and repeat the comparison.
