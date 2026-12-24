# Relay

Relay draws the Mermaid diagrams in your Markdown: flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs. The drawings look finished without any styling. Comments in the same source animate what happens step by step, and a part can hold a diagram of its own. A task in a Gantt chart can lead to the parts of a system it changes.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]

  %%@relay 1
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@step saved "The store confirms the write"
  %%@send api -> jobs
  %%@state jobs done
```

**Status, 24 December 2026.** The library, player, reader, Playground, VS Code extension and landing page work and are tested. Relay reads eleven diagram types with Mermaid 13's parsers and draws nearly all of their syntax. [Language.md](Language.md) has what it draws, changes and refuses in each. Mermaid itself draws the pie charts, XY charts, mindmaps, timelines and Git graphs, in Relay's colors. The package has a `relay` command that checks, draws, renames and links diagrams, teaches a coding agent to use it, and serves the same tools over MCP. A team can set its own colors, and an author can color parts in one diagram. Any type can sit inside a part of a flowchart, a sequence, a state, ER or class diagram or a Gantt chart. Rarer types stay with the page's own Mermaid. Nothing is published: the npm package is private, and the name, logo and domain are undecided. Next are [quality and accessibility checks](RFCs/025-assurance.md), the [participant pilot](RFCs/026-pilot.md) and [distribution](RFCs/027-release.md), which need a new release candidate because the drawings and the public entries have changed since [516076b44fe0](evidence/024/README.md). The command is described in [docs/install.md](docs/install.md).

## Try it

You need Node 24.

```sh
npm ci
npm start                                  # Playground and Read, http://localhost:4322/relay/
npm --prefix apps/landing ci
npm --prefix apps/landing run dev          # the landing page
npm run diagrams -- Examples/shop.md       # what Relay drew in a file, and what to fix
npm --prefix apps/cli ci
npm run build:cli
node dist/cli/relay.js --help              # the relay command, which ships in the package
```

[Write a diagram](docs/author-guide.md), [draw a large system](docs/large-systems.md), [install the library or the extension](docs/install.md), or see the [example documents](Examples/shop.md).

## What it does, and where to read about it

| Feature | How to write it | Every rule | Example |
| --- | --- | --- | --- |
| Flowcharts | [Guide](docs/author-guide.md#flowcharts) | [Reference](Language.md#supported-graph-language) | [shop.md](Examples/shop.md) |
| Stories, played step by step | [Guide](docs/author-guide.md#tell-a-story) | [Reference](Language.md#story-language) | [relay-walkthrough.md](Examples/relay-walkthrough.md) |
| Sequence diagrams | [Guide](docs/author-guide.md#sequence-diagrams) | [Reference](Language.md#sequence-diagrams) | [checkout.md](Examples/checkout.md) |
| State diagrams | [Guide](docs/author-guide.md#state-diagrams) | [Reference](Language.md#state-diagrams) | [plan-long.md](Examples/plan-long.md) |
| ER diagrams | [Guide](docs/author-guide.md#er-diagrams) | [Reference](Language.md#er-diagrams) | [plan-long.md](Examples/plan-long.md) |
| Class diagrams | [Guide](docs/author-guide.md#class-diagrams) | [Reference](Language.md#class-diagrams) | [The landing page's shop](apps/landing/src/diagrams/shop.md) |
| Gantt charts, with links to what a task changes | [Guide](docs/author-guide.md#gantt-charts) | [Reference](Language.md#gantt-charts) | [plan.md](Examples/plan.md) |
| Pie and XY charts | [Guide](docs/author-guide.md#charts-mindmaps-timelines-and-git-graphs) | [Reference](Language.md#charts-mermaid-draws) | [pie.md](Examples/pie.md), [xychart.md](Examples/xychart.md) |
| Mindmaps, timelines and Git graphs | [Guide](docs/author-guide.md#charts-mindmaps-timelines-and-git-graphs) | [Reference](Language.md#charts-mermaid-draws) | [mindmap.md](Examples/mindmap.md), [timeline.md](Examples/timeline.md), [git-graph.md](Examples/git-graph.md) |
| A diagram inside a part | [Guide](docs/author-guide.md#open-a-part), [large systems](docs/large-systems.md) | [Reference](Language.md#view-declarations) | [inside.md](Examples/inside.md) |
| Colors and a legend in one diagram | [Guide](docs/author-guide.md#colors) | [Reference](Language.md#colors-and-the-legend) | [colors.md](Examples/colors.md) |
| A team's own colors | [Install guide](docs/install.md#use-your-own-colors) | | |
| The `relay` command, links to Playground, and tools for coding agents | [Install guide](docs/install.md#check-a-file-from-the-command-line) | | |
| The VS Code preview | [Extension guide](apps/vscode/README.md) | | |

## Work on it

[AGENTS.md](AGENTS.md) has the commands, the map of the code and the rules, for people as well as agents. Run `npm run verify` before you commit.

## Project tracker

A row can start when every RFC it requires is Done and its outside inputs exist. Rank is the earliest it could run. IDs don't change when the schedule does. The [engineering guide](RFCs/README.md) has the dependency graphs and the module agreements.

States are Ready, Active, Waiting, Blocked, Done and Later. "Awaiting review" means it's built and tested, and the owner hasn't accepted it formally. To take a row, put your name on it and set it to Active. If something blocks it, say what in the last column. When it's finished, link the [evidence](RFCs/README.md#closing-an-rfc). This table owns current status.

The owner accepted 011, 012 and 014 to 023 on 24 December 2026. The checks their evidence leaves open, such as real phones, screen readers and Firefox, are in [025](RFCs/025-assurance.md#checks-carried-over), and those that need participants are in [026](RFCs/026-pilot.md).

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
| 4 | [011 · Parse graphs and Relay commands](RFCs/011-source.md) | 010 | Done | Astra | [Graph and command checks](evidence/011/README.md) · Two Mermaid versions |
| 4 | [012 · Compile time, state and transcripts](RFCs/012-story.md) | 010 | Done | Astra | [Seek and transcript checks](evidence/012/README.md) · Boundary and replay results |
| 4 | [013 · Place components and route connections](RFCs/013-geometry.md) | 010 | Active | Astra | [Geometry and label checks](evidence/013/README.md) · Device and routing review pending |
| 4 | [014 · Resolve Markdown blocks and view trees](RFCs/014-documents.md) | 010 | Done | Astra | [Document resolution](evidence/014/README.md) · Two hosts and range checks |
| 4 | [015 · Validate and serialize prepared scenes](RFCs/015-payload.md) | 010 | Done | Astra | [Scene and view index codecs](evidence/015/README.md) · Rejection and browser results |
| 5 | [016 · Ship the static compiler and SVG renderer](RFCs/016-render.md) | 011, 012, 013, 015 | Done | Astra | [Static gallery](evidence/016/README.md) · Visual comparison is in 025 |

### Interaction, publishing and apps

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 6 | [017 · Add playback and step inspection](RFCs/017-player.md) | 016 | Done | Astra | [Playback, zoom walkthrough and QA guide](evidence/017/README.md) |
| 6 | [018 · Build documents and publish through remark](RFCs/018-publish.md) | 014, 016 | Done | Astra | [Publication, validation and agent diagnostics](evidence/018/README.md) |
| 7 | [019 · Navigate connected diagrams](RFCs/019-explorer.md) | 014, 017 | Done | Astra | [Navigation, interruption and phone traces](evidence/019/README.md) |
| 8 | [020 · Expose the embeddable Markdown reader](RFCs/020-reader.md) | 018, 019 | Done | Astra | [Embedded reader, revision races and limits](evidence/020/README.md) |
| 9 | [021 · Build the browser Read view](RFCs/021-read.md) | 020 | Done | Astra | [Local documents and editing](evidence/021/README.md) |
| 9 | [022 · Build Playground and export](RFCs/022-playground.md) | 020 | Done | Astra | [Live editing, repair and export](evidence/022/README.md) |
| 9 | [023 · Package the VS Code extension](RFCs/023-vscode.md) | 020 | Done | Astra | [Packaged build and desktop profiles](evidence/023/README.md) |

### Release candidate and acceptance

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 10 | [024 · Integrate and freeze a release candidate](RFCs/024-candidate.md) | 021, 022, 023 | Done | Claude | [Frozen candidate 516076b44fe0](evidence/024/README.md) |
| 11 | [025 · Verify quality, accessibility and cost](RFCs/025-assurance.md) | 024 | Waiting | Unassigned | Browser, visual, privacy and performance record |
| 11 | [026 · Run the product acceptance pilot](RFCs/026-pilot.md) | 024 | Waiting | Unassigned | R1 through R6 results on frozen artifacts |
| 12 | [027 · Prepare distribution and rollback](RFCs/027-release.md) | 025, 026 | Waiting | Unassigned | Verified packages, guides and rollback rehearsal |

### After the candidate

| Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- |
| [030 · Landing page](RFCs/030-landing.md) | 019, 020 | Done | Claude | [Delivery record](Plans/landing.md) · Going public waits for 027 |
| [031 · Authoring large systems](RFCs/031-authoring.md) | 018, 023 | Done | Claude | [Delivery record](Plans/authoring.md) |
| [Agent tools](Plans/agent-tools.md) | 031, then 027 to go public | Done | Claude | [Delivery record](Plans/agent-tools.md#log) and [trials](Plans/agent-tools-briefs.md#results). An agent with only the packed package drew a 15-view system without warnings |
| [Hosted MCP server](Plans/agent-tools-hosted.md) | Agent tools, a domain and a host | Blocked | Unassigned | A chat app draws a diagram with nothing installed |
| [032 · Mermaid 13, the diagram types people use](RFCs/032-mermaid.md) | 031 | Done | Claude | All nine steps are built: [parser, link IDs, color roles and shared pieces](Plans/mermaid-foundation.md), then [sequence diagrams and the rest of flowcharts](Plans/mermaid-sequence-flowcharts.md). Step 6 is [state, ER and class](Plans/mermaid-structure.md). Step 7 is [Gantt](Plans/mermaid-gantt.md) and step 8 is [the agent tools](Plans/agent-tools.md). Step 9 is [the charts Mermaid draws](Plans/pictures.md) |

### Optional follow-up after v1

| Rank | Technical RFC | Requires | State | Owner | Exit evidence |
| --- | --- | --- | --- | --- | --- |
| 13 | [028 · Evaluate Obsidian Reading View](RFCs/028-obsidian.md) | 027 | Later | Unassigned | Post-v1 support decision for notes |
| 13 | [029 · Evaluate VitePress and markdown-it](RFCs/029-vitepress.md) | 027 | Later | Unassigned | Post-v1 support decision for sites |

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
| How to set your own colors | [Install guide](docs/install.md#use-your-own-colors) |
| What the reference diagrams must show | [Complete source examples and expected outcomes](Scenarios.md) |
| How the library should look and behave | [Design system](DESIGN.md) |
| How to judge the result | [Quality bar](Quality-bar.md) |
| How the compiler, layout and player fit | [Architecture](Architecture.md) |
| Product milestones and RFC mapping | [Numbered plans](Plans/README.md) |

## Technical decisions from the spikes

| Area | Start with | What could change the decision |
| --- | --- | --- |
| Composition | [ELK Layered](evidence/001/README.md) with Relay assigning ports and checking whole layouts. Use [system text measurements](evidence/002/README.md#layout-retest) with a 1 px allowance per line. | A custom router proves necessary, system type misses the visual floor, or phone stories lose labels or context. Compare Atkinson at the same size. |
| Source | [Mermaid 13's own parser](RFCs/032-mermaid.md#1-use-mermaid-13s-parsers-instead-of-extending-ours) for the graph, and a scanner for `%%@` lines. Let each host parse Markdown and [verify source ranges](evidence/005/README.md) before edits. | A Mermaid upgrade breaks its syntax tree, an accepted graph loses meaning, authors repeatedly need help, or edits cannot preserve surrounding Markdown. |
| Playback and interiors | [Step checkpoints with timed changes](evidence/004/README.md#scale-retest), a guarded playback controller and [one history per figure](evidence/007/README.md#motion-preference-retest). | Real SVG misses frame budgets, an arrival repeats, or readers lose their place returning to a parent. |
| Hosts | One reader for local Markdown, Playground and the [dedicated VS Code preview](evidence/006/README.md). Precompile published articles with remark. | A packaged extension cannot work offline, preserve ordinary Mermaid or restore source positions. |
| Reuse | Compare the generated result against the [matched alternatives](evidence/008/README.md). | An existing tool meets the design, comprehension, accessibility and integration requirements with less custom work. |

## Evidence so far

The research uses the local landing-page sources and the linked external documentation. For the checked graph fixtures including the platform and shop, Mermaid 11.16.1 and 12.4.1 parsed the underlying graphs with and without the proposed comments. This compatibility check covers only graph structure. The plans still need to establish visual quality, responsive layout, author effort and reader comprehension. The [static package](evidence/010/README.md) has no runtime imports from the experiments. The [player and explorer](evidence/017/README.md) consume prepared scenes without the graph compiler.

## How it got here

### Working proof of concept

**Proceed recorded on 15 December 2026.** The owner requested Phase 2 after reviewing the Phase 1 direction. The original [walkthrough](Plans/Proof-of-concept.md#stop-for-a-product-decision) is tagged `poc-phase-1` on `deliver/poc`. The [motion refinement](evidence/poc/motion/README.md) at `bb64d2d` is the starting point for integration.

| Task | Requires | State | Owner | Result |
| --- | --- | --- | --- | --- |
| POC-1 · Compile pasted Markdown | Completed spikes | Done | Astra | [Compiler and story checks](evidence/poc/README.md#walkthrough-results) |
| POC-2 · Local preview | Completed spikes | Done | Astra | [Editable examples and two widths](proof/poc/README.md) |
| POC-3 · Generate and animate SVG | POC-1 | Done | Astra | [Measured layouts and playback](evidence/poc/README.md#what-ran) |
| POC-4 · Join and review | POC-2, POC-3 | Done | Owner | [Hands-on walkthrough](proof/poc/README.md#five-minute-qa) |

#### What followed

| Milestone | Execution scope | Result |
| --- | --- | --- |
| Confirm feasibility | Finish 008 and 009, then accept 010 | Verified study, actual rr and Foreman comparisons, [platform and interiors](Examples/platform.md), foundation decisions |
| Build the library | 011–016, then 017 and 018 in parallel | Production static output, interactive player and Markdown publication |
| Build the reading and authoring products | 019 after 014 and 017, then 020 once 018 and 019 join. Run 021–023 together. | Nested explorer, shared reader, Read, Playground and VS Code |
| Verify and hand off | 024, then 025 and 026 in parallel, then 027 | One candidate with release evidence and rollback instructions |
| Evaluate other hosts | 028 and 029 independently after 027 | Optional Obsidian and VitePress decisions |

### Integrated feasibility preview

Phase 2 joined the spikes into one local proof: [the proof](proof/009/README.md), [its comparisons and checks](evidence/009/README.md) and [a recording](evidence/009/walkthrough.mp4). The owner approved Phase 3 on 15 December 2026 after reviewing it, then Phases 4 and 5. The [static](Plans/static.md), [interactive](Plans/interactive.md), [apps](Plans/hosts.md) and [candidate](Plans/candidate.md) records cover what came next.

See the [independent review of all 29 RFCs](RFCs/Review.md) for the findings, corrections and remaining decisions.
