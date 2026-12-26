# Product milestones

**Where things are.** The library, player, explorer, reader, apps, command and landing page are built. The [tracker](tracker.md) owns current status, and the [roadmap](roadmap.md) ranks what's left before Relay is marketed. The repository and the site are public. The npm package [isn't published yet](public-release.md#not-done-yet), and neither is the [editor extension](daily-use.md#put-it-in-the-stores). Quality review and the pilot are still open.

A plan stays in this folder while something in it is left to do. When it's finished, set its status, move it to [done/](done/) with its links, and move its row to the second table.

## Current

| Plan | Covers | What's left |
| --- | --- | --- |
| [Roadmap](roadmap.md) | The order of the work, up to marketing Relay and after | Five items before the line |
| [Public release](public-release.md) | The public repository, the site and the npm package | [npm, the GitHub release and two Cloudflare settings](public-release.md#not-done-yet) |
| [Daily use](daily-use.md) | Relay in a repository where people and agents write docs every day | Publishing 0.2.0, [the stores](daily-use.md#put-it-in-the-stores), a week of use, and pull request comments after launch |
| [Saved diagrams](saved-diagrams.md) | Accounts, projects, share links, published pages and embeds | All of it, after launch. The owner's decisions come first |
| [Hosted MCP server](agent-tools-hosted.md) | The agent tools for chat apps, with nothing installed | All of it, after launch. The owner picks where it runs |

## Done

These record how each part was built. Some end with follow-ups that nobody has taken, and a few of those were fixed later without a note, so check the code before you start one.

| Delivery record | Covers |
| --- | --- |
| [Working proof of concept](done/Proof-of-concept.md), with [its delivery](done/poc.md) | The first page to try, and the proof after it |
| [Static package](done/static.md) | RFCs 010 to 016 |
| [Playback and explorer](done/interactive.md) | 017 to 019 |
| [Reader and apps](done/hosts.md) | 020 to 023 |
| [Release candidate](done/candidate.md) | 024 |
| [Landing page](done/landing.md) | 030 |
| [Authoring large systems](done/authoring.md) | 031 |
| [Agent tools](done/agent-tools.md) | A command, Playground links, a skill and a local MCP server, with [briefs](done/agent-tools-briefs.md) to try them. Links in chat apps and Claude Desktop are in the [launch check](roadmap.md#launch-check) |
| [Mermaid foundation](done/mermaid-foundation.md) | 032, steps 1 to 3: [Mermaid 13 and flowcharts](done/mermaid-flowcharts.md), and [colors people can set](done/theming.md) |
| [Sequence diagrams and the rest of flowcharts](done/mermaid-sequence-flowcharts.md) | 032, steps 4 and 5, from the [sequence plan](done/sequence.md) |
| [State, ER and class diagrams](done/mermaid-structure.md) | 032, step 6, from [its plan](done/structure-diagrams.md) |
| [Gantt charts](done/mermaid-gantt.md) | 032, step 7, from [its plan](done/gantt.md). Two people still have to try it |
| [Charts and other types](done/mermaid-pictures.md) | 032, step 9, from [its plan](done/pictures.md) |
| [Relay's own charts](done/picture-design.md) | Pies, XY charts, mindmaps, timelines and Git graphs drawn by Relay, and color in data tables |
| [Site quality](done/site-quality.md) | A plainer landing page, a docs home and a privacy page |
| [Building daily use](done/daily-use-build.md) | Version 0.2.0: ordinary Mermaid in many files, `relay preview`, the extension, and drawing in VS Code's own Markdown preview |

## The original product plan

[01](01-design/01-claude-mocks.md) records the Switchboard handoff. After a proceed decision, continue [02](02-static/02-feasibility.md) with [008](../RFCs/008-readers.md) and [009](../RFCs/009-proof.md). App requirements are in [Apps](../Apps.md). Steps 06a through 06e are required before release. Plan 09 covers follow-up hosts. These numbered plans stay here because the open quality review and pilot use them. Nobody ticks their boxes, so read the [tracker](tracker.md) for what's done.

| Order | Work | Exit evidence | Requirements |
| --- | --- | --- | --- |
| 01 | [Switchboard handoff · selected](01-design/01-claude-mocks.md) | Reference pack, decisions and open tests | P0, P5, P8–P11 |
| 02 | [Working demo and owner review](done/Proof-of-concept.md), then [prove automatic layout and integration](02-static/02-feasibility.md) | Generated platform and interiors, routing comparison, author edits, study results and editor path | P0, P1, P2, P10, P11 |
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
