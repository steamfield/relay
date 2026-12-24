# Why the diagram takes longer than the explanation

An engineer writing a “How it works” section can draw a request path in a few lines of Mermaid. To show **why two calls have to wait while a third keeps working**, the engineer also has to show who holds each resource, when it becomes available and which caller wins the retry. The reader also needs to know which callers remain blocked after the transfer.

The rr and Foreman authors solved this twice. They wrote separate scene models, SVG components, compact layouts and narration. A change to the story can touch every one of those pieces. Our goal is to let the next author make that change in the Markdown file that explains the system.

**The two local examples set the minimum for design and interaction quality.** Replacing a custom diagram only succeeds if the result deserves the same space on a landing page. Faster editing cannot make up for a diagram that feels generic, loses the reader during a transfer or becomes a shrunken desktop picture on a phone.

## Who needs this

| Person and situation | What they need to do | Evidence of success |
| --- | --- | --- |
| A developer publishing a project page | Turn a familiar graph into something they are happy to put beside their product UI. Change a worker name or add a retry in review. | The diff describes the system. Nobody adjusts a path or writes a timer. |
| A reader evaluating that project | Work out what happens while one part is blocked. Miss a step, go back and inspect it. | They can name who is waiting, what releases them and who continues. |
| A teammate tracing a failed request | Open just the subsystem that explains the failure and return to the overview. | They can find the worker, explain the retry and resume the original story without losing their place. |
| A documentation maintainer | Use the same explanation in a static build, a narrow article and an interactive page. | The page still teaches the sequence when scripts or motion are unavailable. |

Start with the author who owns a small system diagram in a repository. They care how the page reflects on the project and need to trust that the picture tells the truth after an edit. Large infrastructure inventories and open-ended drawing sessions have different needs.

## Where a new reader first encounters the problem

A maintainer can install a site plugin. Their reviewer may only have a README open in VS Code. Someone evaluating Relay may have only a snippet on the clipboard. If the only way to see the waiting worker is to build the maintainer’s site, the explanation is difficult to review or reuse.

[Mermaid’s editor](https://mermaid.js.org/intro/getting-started.html) supports pasting a diagram. [VS Code](https://code.visualstudio.com/docs/languages/markdown) and [GitHub](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) already understand Mermaid fences. The proposed [apps](Apps.md) give the reader a way to see Relay’s additional story at each stage where the host can run it. The portable fallback remains valuable where it cannot.

## What the two landing pages actually do

These observations come from the local landing-page source. The paths below are relative to `~/Projects/`. The Foreman checkout is named `claude-codex` and its origin is `steamfield/foreman`.

### rr at revision `3e91603`

In `rr/site/src/lib/flow.ts`, `simulate` schedules lock probes, work, retries and results. Each call runs its own process. Two calls can wait on the laptop while one parallel run holds three hosts. `sceneAt` can reconstruct that contention at any point.

In `rr/site/src/components/landing/FlowDiagram.tsx`, `FlowDiagram` shows exactly that moment at 9 seconds before hydration and under reduced motion. A lock on a route has meaning. On wide layouts a process moves between waiting and working slots. Compact mode keeps the slots fixed. Host order reads down a column on a wide page and across a row on a phone. The five step controls seek and play. The ending holds for three seconds and loops.

**Keep** the separate callers, legible ownership, parallel work, result direction, meaningful still and change in reading order. Authors can describe one illustrative run. Reproducing the scheduler, moving every card or importing terminal output would make a poor first requirement.

### Foreman at revision `3a0f6ed`

In `claude-codex/site/src/data/session.ts`, `buildSession` combines sampled events with a scripted narrative. At 19.5 seconds the question from site-commands is pending. Site-console and site-e2e are still running. The daemon routes the question to Claude and the answer back to that same worker.

`site/src/components/landing/SessionDiagram.tsx` in that checkout uses a ten-step index. A reader selecting a step pauses there to read the evidence. `session/SessionCanvas.tsx` gives each worker a consistent place and shows packets traveling both ways. The narrow layout puts the coordinator above the workers and routes traffic down the side. Both projects already share a playback clock.

**Keep** the stable identity, return path, inspectable steps and persistent worker state. The recorded evidence panels belong to the host page. Prefer Foreman's pause-on-selection behavior for reading, with explicit playback for continuing.

## What an author can use today

Research reviewed 14 December 2026. The comparisons describe documented capabilities. They do not measure preference, adoption or ease of use.

| Tool | What already works | Decision for this product |
| --- | --- | --- |
| [Mermaid flowcharts](https://mermaid.js.org/syntax/flowchart.html) and [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html) | Named edges support animation. Ordered steps can move dots, highlight paths and show step numbers. A sequence diagram describes ordered exchanges on lifelines. | Use ordinary flowchart syntax for structure. Our test is whether a reader can inspect a worker's continuing state on that same map, including after a backward jump. Benchmark against ordered steps, not only a static graph. |
| [Beautiful Mermaid](https://github.com/lukilabs/beautiful-mermaid) | Turns Mermaid text into themeable SVG without a browser DOM. Two base colors can drive a full theme. | Treat an unannotated graph as a complete design deliverable. Compare its typography and hierarchy with this renderer before showing motion. |
| [Cinegram](https://github.com/panset/cinegram) | Pairs Mermaid with scenarios, persistent actions, narrated steps, a poster, seeking and export. This is the closest alternative. | Test whether keeping everything inside an ordinary Mermaid fence, with designed system components and narrow layouts, justifies a separate library. Compare the same story directly. |
| [D2 composition](https://d2lang.com/tour/composition/) | Steps inherit the previous board. Compositions can export as animated SVG. | Carry forward state changes so an author can change one worker without restating its peers. Keep topology fixed while playing. |
| [LikeC4 dynamic views](https://likec4.dev/dsl/views/dynamic/) | Describes interactions over a model, including experimental parallel flow blocks. | Make simultaneous work easy to express in a single diagram. Defer a separate architecture model. |

Two reported layout failures make good regression cases. [Mermaid issue 3806](https://github.com/mermaid-js/mermaid/issues/3806) shows a group heading colliding with its contents. [Issue 8580](https://github.com/mermaid-js/mermaid/issues/8580) reports collisions on labeled return paths. These examples establish failure modes, not how often they occur. [GitHub's Markdown documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) also advises checking the host's Mermaid version. A familiar fence cannot guarantee playback in a third-party viewer.

## What still needs proof

The proposed comments preserve a graph in a standard Mermaid viewer. They cannot preserve a refused request, a pending answer or their order there. That trade is worth testing with an actual editing task. A short graph and a longer narrative should remain separately readable in a diff.

The repeated custom work is visible in both projects. Whether other authors will prefer the proposed syntax remains open. If the job is simply showing an ordered request, try native Mermaid first. If teams need multi-scenario presentations or film export, evaluate Cinegram first.

| Hypothesis | Confidence | Test and consequence |
| --- | --- | --- |
| A designed static graph is valuable even without a story. | Medium | Compare unbranded stills on the same page. If readers prefer existing renderers, revisit type, grouping and routing before building a player. |
| Authors will trade a small set of comment lines for control over concurrent state. | Medium | Ask Mermaid users to add a wait and a retry without coaching. If they reach for timestamps or duplicate the graph, revise the language. |
| Automatic layouts can carry both reference stories on phones. | Low | Require the actual node counts and long labels at 360 px. Try a different layout strategy before adding author coordinates. |
| Motion helps readers understand cause. | Low | During design, try the same task with a still plus captions, manual steps and motion. Compare against ordered Mermaid in the pilot. Keep motion optional even if it helps. |

The [product criteria](Product.md) define the decisions those tests inform. The [design comparisons](https://github.com/steamfield/relay/blob/research-archive/mocks/README.md) informed the Switchboard choice. Reader studies and production comparisons are still pending.
