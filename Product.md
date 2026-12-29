# Relay product requirements

Draft for review · 14 December 2026 · Relay is a working name.

Build a JavaScript library for developers explaining systems on product pages and in technical docs. Start with a Mermaid flowchart, a sequence, state, ER or class diagram, a Gantt chart, or a pie chart, XY chart, mindmap, timeline or Git graph. Relay turns it into a finished illustration, then lets the author explain one concrete run in the same Markdown fence. A reader can watch it once, jump to the moment that matters or read the entire explanation without playing anything.

**Switchboard is the chosen visual language.** Start with the [implementation handoff](Plans/01-design/01-claude-mocks.md). An ordinary diagram, a connected set of interiors and a story share the same component and layout rules.

**The release bar is the quality of the illustration and the experience of reading it.** Relay must be a substantial improvement over stock Mermaid even on an unannotated diagram. For animated stories, the custom rr and Foreman experiences are the minimum acceptable quality on desktop and phone. A library that saves engineering time but produces a visibly cheaper result fails. [Quality-bar.md](Quality-bar.md) defines the comparisons that can block release.

**First audience.** A developer needs a “How it works” diagram that survives the next code review. They can paste a graph into a browser before installing anything. A reviewer can read the same Markdown document in VS Code or the web reader. A maintainer can adopt one diagram on an existing page. Keep the rest of the site's Mermaid renderer working. Relay draws the [eleven types](RFCs/032-mermaid.md#what-parity-means) people use most, and every other type stays with the site's Mermaid.

## First use

An author already has this block in a Markdown file.

```mermaid
flowchart LR
  app[Checkout] --> api[Orders API] --> jobs[(Order store)]
```

With the Relay renderer selected, the page gets a quiet, typeset diagram with an identifiable store, aligned connectors and a narrow layout. It has no player controls. The author adds the following lines *inside the same fence* to explain a slow write.

```text
  %%@relay 1
  %%@poster waiting
  %%@step submit "Checkout submits the order"
  %%@send app -> api
  %%@state api running
  %%@step waiting "The API waits for the store"
  %%@send api -> jobs
  %%@state api waiting "Awaiting write"
  %%@state jobs running
  %%@step saved "The store confirms the write"
  %%@send jobs -> api "Saved"
  %%@state jobs done
  %%@state api done
```

The poster shows the API waiting and the store working. “Play from start” begins at submission. Selecting “The store confirms the write” plays the reply and pauses with both participants done. Selecting the preceding step plays the request and restores the wait. Renaming `Orders API` changes one label. Renaming the ID without changing its references produces a diagnostic at the stale reference.

[Language.md](Language.md) defines the v1 dialect. [Scenarios.md](Scenarios.md) contains complete examples and the facts each must communicate. Use this syntax in the prototypes. Record any changes from the authoring test before freezing the public API.

## What ships

| ID | Required behavior | Acceptance |
| --- | --- | --- |
| P0 | Match or exceed each reference experience and decisively improve on Mermaid in appearance and readability. | Pass the [visual and UX review](Quality-bar.md) on default output. No per-example styles, bespoke components or manual path adjustments. |
| P1 | Render the Mermaid [flowcharts](Language.md#supported-graph-language) and [sequence](Language.md#sequence-diagrams), [state](Language.md#state-diagrams), [ER](Language.md#er-diagrams) and [class](Language.md#class-diagrams) diagrams, [Gantt charts](Language.md#gantt-charts), and [pie charts, XY charts, mindmaps, timelines and Git graphs](Language.md#charts) Relay supports without annotations, style code, coordinates or a theme choice. | The plain checkout graph works on a server and in a browser. It has a readable text equivalent and no inactive player. |
| P2 | Keep the graph and optional story in one source block. | Mermaid 13 accepts the annotated examples as graphs, and Relay reads them with Mermaid's own parser. It reports syntax it doesn't draw with a location and a repair, and warns about anything it leaves out. |
| P3 | Let a named step contain several hops and simultaneous transfers. Show the message, refusal or delivery, continuing work and independent ownership. Reuse subtitles and status summaries across roles. | All three stories can be authored without per-example components, custom CSS or JavaScript. A replay and a backward jump agree on all facts. |
| P4 | Give the reader control over pace. | Play from start, Pause, Continue, Replay and named step selection work with a keyboard and pointer. A manual pause survives leaving the page and coming back. |
| P5 | Preserve meaning across device sizes, light and dark, themes and motion preferences. | Both reference posters pass the [design checks](DESIGN.md) at 360 and 1120 px. Print, no-script and reduced-motion readers get the story in order. |
| P6 | Integrate with a site build and an existing web page. | One framework-independent JS library, a Markdown transform for a remark-based build, a static SVG export and an optional browser player. A page can mount two diagrams independently. |
| P7 | Make errors recoverable. | [Authors and AI agents can identify and repair invalid Markdown](Plans/03-motion/06e-validation.md) using the same diagnostic. A malformed selected block fails the build with source context. A live author preview keeps its last good result clearly marked stale. A playback failure leaves the static explanation intact. |
| P8 | Read a whole Markdown file or pasted document with inline SVG diagrams in the web reader or an embedded reader. | Prose, unrelated code and multiple diagrams remain in place. A bad block affects only that block. |
| P9 | Paste a graph, fence or document into Playground and get a local preview without setup. | Copy a marked fence, edit a single block in context and download a selected SVG or revised document without uploading the source. |
| P10 | Open **Relay: Open Side Preview** from the editor or Explorer in VS Code or Cursor. Keep following the file after its tab closes. | Show unsaved edits and export SVG. Problems, quick fixes, highlighting, snippets, completion and hover work without the preview. |
| P11 | Open a component or named group as its own system diagram in the same Markdown document. Any type Relay draws opens inside any other. | Navigate three levels by diagram or outline, jump to a sibling and return to the exact paused frame. Print and no-script views retain every explanation. Pass R6 in addition to cross-host checks. |
| P12 | Pick a [theme](docs/themes.md) and set a team's [colors](docs/colors.md) once for a site, an app or the editor. | Five themes, or one changed into the team's own. No theme moves anything or changes what a drawing says. Ten color roles, for light and dark. Every drawing follows, playing or still, with connected views and exports included. A pair that is hard to read gives a warning and never blocks a build. |
| P13 | Follow a crowded still flowchart one connection at a time. | Select a part by pointer, touch or keyboard. Its links stay at full strength, the rest fades, and From and To list each connected part with the words on its link. Moving on keeps the way back marked. Print shows everything. |
| P14 | Split a crowded drawing without losing a link, and put a diagram inside a part. | An agent uses the command or MCP, and a person **Edit parts** in Playground or `relay preview`. All call the same functions. An edit reports the links that cross and the ones that became one, or refuses with the line in its way. |

## Reading and authoring

[Apps.md](Apps.md) defines the reader, Playground and VS Code journeys and the supported host matrix. Use the [mixed document](Examples/relay-walkthrough.md) to check adoption without converting a repository. One browser app shares a document between Read and Playground. A desktop extension serves the same author in their editor. Both ship with the library in v1.

## Explore inside a component

A reader who sees that Payments is waiting can open it, follow the timeout into Retries, then return to the same point in the shop's story. Entering a component zooms the entire map toward it. Its connections move with it as the interior comes into focus. Back reverses the journey. The shared outline lets readers jump branches directly. A static system should offer the same exploration without introducing playback controls.

The [nested diagram requirements](specs/2026-12-14-nested-diagrams.md) and [06d](Plans/03-motion/06d-nested-diagrams.md) are part of v1. Each adjacent `%%@view` fence carries its own graph and optional story. In a Mermaid-only host each graph can stand alone. Any type can sit inside a part, participant, state, table, class, task or named group. Nothing opens inside a pie chart, XY chart, mindmap, timeline or Git graph. The part says what is inside: “3 inside” for a flowchart, “6 messages”, “8 states”, “6 tables”, “6 classes” or “6 tasks”, and “Pie chart” or “Timeline” for a chart. A participant with the opened part's ID is drawn as that part. The [platform](Examples/platform.md) tests composition and the [shop](Examples/shop.md) tests a reader moving between independent stories. A task in a [plan](Examples/plan.md) leads to the parts it changes in a separate diagram of the same document, and a button there leads back to the task.

## Publishing choices

**Markdown sites.** Install the transform once. By default it processes only `mermaid` fences containing the Relay marker. A recognized Relay command without the marker triggers a build diagnostic so an edit cannot silently erase the story. Add `%%@relay 1` alone to select a fence. A sequence then plays by message. A site can opt into plain diagrams of every type Relay draws with `plain: true`. Pass unsupported unmarked forms back to Mermaid with a warning. Choose `plain: 'warn'` to warn on syntax errors in ordinary fences too. The host sets autoplay and loop policies when mounting the player, independently of the Markdown source. Keep unrelated diagrams with the site's current renderer. No arbitrary script or third-party request comes from a diagram.

**JavaScript pages.** Pass the block body to the compiler, render a figure during the build or on the server, then mount the player if desired. A browser-only page can run the same compiler. No account or hosted editor is required. Use the reusable reader for full documents and Playground to check edits.

**Coding agents.** The command and MCP tools read ordinary Mermaid. An agent can't see a drawing, so the [`relay` command](docs/command.md) tells it what was drawn and what to fix, and saves pictures it can look at. Check files, folders and patterns together. A local browser preview follows edits and asks before replacing changes on disk. A skill teaches the agent to do both before it says it's finished. Apps without a shell get the same tools from a local MCP server.

**Other Markdown viewers.** [Mermaid ignores standalone comments](https://mermaid.js.org/syntax/flowchart.html). A viewer with compatible Mermaid support can draw the underlying topology using its own theme. It will omit the story and Relay styling. If the event sequence matters, publish a selected SVG with adjacent prose explaining it. Provide matching light and dark exports for sites that switch between the two. For the interactive version, link to a page running the player.

## Reader contract

| Moment | What the reader sees or does |
| --- | --- |
| Before scripts load | The selected still, complete step list with outcomes and the description. No inert buttons. |
| Ready | Label the still “Preview” with its step number. Show a compact row with “Play from start”, caption, step position, Previous and Next. Put the state summary, ordered transfers, named steps and full transcript in one accessible Walkthrough disclosure. Default behavior is manual playback. A host can choose to start once when visible. |
| Sequence before Play | Unless the author picked a preview, show the whole conversation with every branch, the step or message count and the first caption. No step is selected. Next starts the first step. |
| Sequence during play | Keep each arrival marked until the step ends. A two-way message turns back halfway through. For automatic steps, show the caption, slider and position between Previous and Next. On a phone, pin the names, states and reasons above the current rows. A name can open its view. Show all reveals the whole conversation without moving the playhead. |
| State diagram during play | Mark the current state with “Now”, and say it under the caption: “Now: Paid”. When two things happen at once, name both. A step moves only along the arrows the author drew. On a phone, crop a tall drawing to the step, with a button for all the states. |
| Playing | The current caption changes at the step boundary. The active message names its sender and recipient. At each arrival, update the relevant states together. Keep the outcome of earlier hops available through the step. Unchanged workers keep their previous state. |
| Playing one step | A named step starts at its own departure, plays all its hops and pauses on the final result. Selecting it again replays it. A different selection interrupts immediately. A state-only change takes effect at once. Continue resumes the full story, including any remaining reading time. Replay starts the story at zero. |
| Inspecting | Scrubbing pauses at the requested instant. Selecting a delivery pauses at that arrival. Keep the caption, current step, route outcomes and ordered explanation available. Preserve focus and page position. |
| Paused or out of view | The current frame holds. Continue resumes a manual pause. Returning resumes only playback that the reader left running. A hidden tab never advances the story. |
| Complete | Hold the last outcome. Replay starts a fresh run. An optional landing-page loop holds the result for three extra seconds before restarting. |
| Motion disabled | Keep the still and all step descriptions. With scripts, step selection switches instantly between settled states. No timed playback. |
| Something fails | If enhancement fails, restore the poster and transcript. A host without any successful render shows an escaped source block and a concise diagnostic. |

## Scope and release decisions

**First product checkpoint.** Before completing the remaining RFCs, deliver the [working proof of concept](Plans/done/Proof-of-concept.md). An author pastes and changes Markdown on one local page. A reader sees the generated result, inspects a held exchange and explores one subsystem without losing their place. Review the actual interaction on desktop and phone. Stop for a decision to continue, revise or stop. This tests the core experience early. All v1 acceptance criteria still apply.

After a proceed decision, work through these milestones.

1. **Feasibility.** Generate the platform and its interiors from source, compare layout engines and test the selected direction against the originals. Complete competitive and formative comparisons in Plan 02.
2. **Static milestone.** An author renders an ordinary graph and the two reference posters, with readable fallbacks. A selected step can be rendered directly without a clock.
3. **Playback milestone.** An author adds or changes a retry in Markdown. A reader can follow the change, pause and inspect the result. Repeat the demo’s playback checks against the production library.
4. **Authoring milestone.** Use the reader, Playground and the packaged VS Code extension on one unchanged Markdown document. Check the actual site build and external fallback.
5. **First release.** Package the verified interfaces, documentation, accessibility behavior and examples once both reference cases, the billing case, nested walkthrough and an unfamiliar author-supplied diagram pass.

Consider native Mermaid `step` import and additional site adapters after observing real migrations. Defer arbitrary CSS, visual editing, log ingestion, simulation, runtime choice between alternate storylines, GIF/video export and framework wrappers. The first release animates exchanges on a fixed system map, the messages of a sequence, and one thing moving through its states. ER and class diagrams show structure, a Gantt chart shows dates and the other charts show amounts, ideas or history, so they have no steps. A flowchart with no story stays still because topology alone cannot tell us event order. A sequence gives the order itself, so `%%@relay 1` is enough to play it. A state diagram shows every way through, so its author picks one with steps.

## How we will judge it

These are proposed decision thresholds for a small pilot. They are not measured results. Keep each task outcome and time, including failures.

| Test | Procedure | Decision threshold |
| --- | --- | --- |
| R1 · Static quality | Run the blind plain-graph comparison and the reference review described in [Quality-bar.md](Quality-bar.md). | Pass each diagram and width independently. A strong hero cannot compensate for a weak default. |
| R2 · Author effort | Five Mermaid users who have not seen the answer start with the checkout graph, the web Playground and a one-page guide. Ask them to add a wait, a reverse confirmation and a retry, then rename the store. | Four finish correctly within ten minutes each, without help or CSS. Record first error and recovery. |
| R3 · Comprehension | Five readers see the two reference stories before the other comparison tasks. Ask both [scenario questions](Scenarios.md) per story, alternating order and width. | At least four of five answer both correctly within 45 seconds on each story. Investigate misses against the early still and step-through study. |
| R4 · Integration | A maintainer uses the packaged README on a fresh Markdown site and a plain HTML page. Disable scripts, change width and remove and remount a player. | Both examples work without project-specific rendering code. No missing facts, duplicate controls or stale activity. |
| R5 · Portability | From a clean browser and editor profile, perform the [cross-host walkthrough](Apps.md) using release artifacts. | Four of five first-time authors get a diagram within 30 seconds of pasting a valid example. All hosts agree on the story, the edited source and the selected SVG. The reader and Playground work without a site build. Only the editor requires the VSIX. |
| R6 · Nested navigation | Follow the [shop task](specs/2026-12-14-nested-diagrams.md) from the overview through Retries, across to Orders and back. | Four of five readers locate the queue, retry worker, delay and closing event and return unaided within 90 seconds. Keyboard and reduced-motion paths must also work. |

Use the [shared pilot protocol](Quality-bar.md) to schedule R1 through R6. A pilot flags problems to investigate. It cannot establish general superiority. If P0, R1 or R2 fails, revise the default design or language and repeat that task before freezing the public API. A miss on R3 calls for checking captions and the chosen still before adding effects.

## Handoff

Start with the [problem and evidence](Problem-statement.md), then use the [Switchboard handoff](Plans/01-design/01-claude-mocks.md) and [Plan 02](Plans/02-static/02-feasibility.md). [Architecture.md](Architecture.md) records the engineering choices still subject to a prototype. [Plans](Plans/README.md) maps every requirement to an implementation check. The product owner decides the final project and package names before distribution.
