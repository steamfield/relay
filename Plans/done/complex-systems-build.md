# Plan: Complex systems that are easy to draw and easy to read

Done on 29 December 2026.

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.4.0/shared/scripts/plan_graph.py
Started: 2026-12-29. Timebox: none. Landing branch: deliver/complex-systems.
Gate: `timeout -k 15s 65m rr gate` (about 300s; the baseline failed 4 command tests on `prod` for want of `CHROME_PATH`, which the scaffold sets). Filtered tests: `rr t --no-phases tests/<file>.test.mjs`, `rr cli-unit tests/<file>.test.ts`. Typecheck: `npm run check`, and `npm --prefix apps/cli run typecheck` for the command.
Runner: `rr`. A hook refuses local test runs. Hosts are shared, so runs queue. Never unlock a host.
Worktree setup: `npm ci --no-audit --no-fund && npm --prefix apps/cli ci --no-audit --no-fund && npm run build:cli`.
Lane agents: Codex `gpt-6.3-astra` through T3's `delegate_task` with a worktree each. Reviews: Claude Opus, which didn't write the code.

## Spec

Source: [the feedback](../complex-systems.md) and [its QA report](../complex-systems-qa.md). A person designs a system with an agent, the agent writes the Relay document, and the person has to understand it by looking. So each change has to help an agent say something complex clearly, or help a person see it. People adjust what the agent made with a few direct tools, and those call the same edits the agent calls. OpenStudio works this way: every change goes through one set of operations, whoever makes it.

### Verdict on the feedback

| Feedback | Verdict | Why |
| --- | --- | --- |
| Editing and export target the plan after following a task | Do, phase 1 | A bug. It edits and exports the wrong diagram |
| Playback panel covers the focused control | Do, phase 1 | A bug for keyboard readers |
| JSON and MCP hide what a link leaves out. `check` says nothing of skipped types | Do, phase 1 | An agent can't tell the person what's missing |
| A link opens on the view and step it was made from | Do, phase 1 | Today the picture and its link can tell opposite stories |
| MCP draws nothing and reports success | Do, phase 1 | The agent believes it delivered |
| Usable name for each result, and a refusal when a name is ambiguous | Do, phase 1 | `line 8` works but nothing says so, and an ambiguous path silently draws the first |
| Bare Mermaid sent to MCP | Do, phase 1, as a refusal with the exact replacement | Accepting it would leave the agent holding a document that doesn't work elsewhere |
| Download Markdown is disabled while the source has an error | Do, phase 1 | It blocks saving unfinished work |
| "6 of 7 messages on this path" | Do, phase 1 | The overview and the player disagree |
| Repairs for repeated membership and late settings | Do, phase 1 | They name the problem and not the fix |
| Entry point and main route placed first | Do, phase 1 | Regional failover is drawn upside down. One ELK setting fixes it |
| Report the assumed phone width | Do, phase 1, the number only | A configurable width would add an option nobody asked for twice |
| Extract parts into a subsystem | Do, phases 2 and 3 | The largest gain. The repair for a crowded drawing has no tool today |
| Follow connections one hop at a time | Do, phase 2 | It is what makes 34 links readable |
| Add a diagram inside a part | Do, phases 2 and 3, small | Wiring paths and neighbors is the error-prone part. The words are the author's |
| Editing in the drawing | Do, phase 3, as a small panel: name, add inside, move out | A person adjusts what the agent made. A full outline editor isn't needed for that |
| Fail `relay link` by default when it leaves something out | Don't | A repository may use types Relay doesn't draw. An explicit list in every output solves the harm |
| Offer the nearest surviving parent when a link's target is gone | Don't | The link carries its own document, so a target is missing only in a hand-edited link. A notice is enough |
| Versioned result formats and a migration guide | Don't | No users yet. Fields are added, and changed ones go in the changelog |
| Let Playground copy a link while an ordinary fence has an error, as `relay link` does | Don't | In Playground the author is looking at the error and can fix it. Its links stay strict |
| Named alternative scenarios, moving parts back, expanding a subsystem | Not now | The feedback itself asks to test the need first |
| Reader and author pilots | Not now | They need people. They stay in the ranked plans |
| Higher limits, accounts, a freeform canvas | Don't | The feedback agrees |

In scope: everything marked Do.
Out of scope: everything else in the table, stories inside extraction (a step that names a moved part is refused with its line), extraction from sequences, states, tables or classes, connection following while a story is on screen.

Assumptions:
- Links stay readable by the newest Playground only. Links made before this change still open.
- New views are separate fences, directly after their parent.
- Edits return text. MCP never writes files. The command writes the file it was given, as `rename` does.
- Undo in the editor is the browser's own, so each tool is one undo step.

Error model: library functions return `Result` with code, sentence, repair and range. An edit that would change the meaning of anything it wasn't asked to change is refused, with the line, and returns no text. The command turns a refusal into its tagged error and a non-zero exit. MCP returns `isError` with the message and the repair. Playground shows the message in its notice and leaves the source alone. Nothing is dropped silently: whatever a link or an edit leaves out or merges is in the returned value.

## Contracts (scaffold commit)

Phase 1, implemented in the scaffold because two lanes call each:

    src/link/index.ts            links that hold diagrams, and where one opens
      interface Destination { fence?: number; view?: string; step?: string }
        fence counts the diagrams in the link from 1. view is a path. step is a step's ID
      encodeLink(markdown, destination?: Destination): Promise<Result<string>>
        appends ?fence=2&view=a.b&step=c to the fragment, only what is given
      destinationOf(fragment: string): Destination    empty when none, ignores malformed parts
      fenceInLink(document, index): number | undefined   place of a document's fence among diagramsOf's
      decodeLink(fragment)          accepts and ignores the destination
    src/markdown/skipped.ts      lists the Mermaid fences Relay left undrawn
      interface Skipped { line: number; type: string; reason: string; repair?: string }
      skippedIn(document, findings?): Skipped[]
        type is the first word of the diagram. findings adds fences whose layout failed. Order is the source's
    src/publish/prepare.ts       Publication gains skipped: Skipped[], and Summary copies it
    src/author/choose-view.ts    chooseView(roots, { view?, step? }): Result<PreparedView>, moved out of sheet.ts
        view is a path or `line N`. A path two views share is refused with the lines. An unknown step is refused
    src/reader/session.ts        Update gains step. path with blockIndex picks that view inside that fence.
                                 A requested step restarts a figure that would otherwise be kept as it is

`chooseView` is exported from `./author`, `skippedIn` and `Skipped` from `./markdown`, `destinationOf`, `fenceInLink` and `Destination` from `./link`. All get lines in `tests/candidate/consumer.test.mjs`.

Phase 2 (scaffolded when it starts):

    src/author/edits.ts          Edit, Edited { markdown, edits }, applyEdits, fencesOf, errorsIn, errorsInRun. Moved out of rename.ts
    src/author/extract/index.ts  extractParts(document, { root, view, parts, into: { id, label } }): Result<Extraction>
    src/author/extract/plan.ts   decides what moves, what crosses and what is refused. Pure
    src/author/extract/write.ts  writes the parent's edits and the new fence from the source's own text
    src/author/extract/verify.ts compiles the result and accounts for every part and link
    src/author/add-inside.ts     addInside(document, part, { type, neighbors? }): Result<AddedView>
    src/author/relabel.ts        relabelPart(document, part, label): Result<Edited>
    src/player/trace.ts          follows connections in a still flowchart. Loaded after the figure

    interface Extraction extends Edited {
      view: string                                  path of the new view
      crossing: { from: string; to: string; label: string; now: { from: string; to: string } }[]
      merged: { from: string; to: string; count: number }[]
    }
    interface AddedView extends Edited { view: string; select: Span }   select is the starter name to type over

## Phases

### Phase 1: What you see is what you share (MVP)

Scaffold: dd535ef62972aa49454d9b17181de4334a88cdc2
Tag: complex-systems-build-phase-1

Demo: `relay link rollout.md --view commerce --step paid`, open it, and Playground is paused on Paid. Follow the plan's first task and choose Edit this view: the ER diagram opens. `relay check mixed.md` lists the two skipped fences. `battle.md` draws Clients at the top.

Test cases:
- link: a destination round-trips with a quoted path and a step; an old fragment decodes and has no destination; a malformed query still opens the document; `fenceInLink` skips left-out fences.
- skipped: `mixed.md` gives architecture-beta and C4Context with lines; an ordinary fence with a syntax error is listed with its reason; front matter and comments before the type; a non-Mermaid fence isn't listed.
- layout: in `battle.md` the entry is above everything it leads to, wide and phone; the order of a drawing without a cycle doesn't change.
- choosing: a path, `line N`, a shared path, an unknown view, a step of a view without a story.
- repairs: repeated membership says to write links between groups after the last group; late sequence settings name every misplaced line and where they go.
- reader: following a plan task makes the destination current, by pointer and keyboard; returning makes the plan current; `update` with a step opens it paused; a focused control isn't covered by the playback panel at 320 x 640, forward and backward; an automatic sequence with a branch says "6 of 7 messages on this path"; the current step follows a replay, a scrub and a pause, and is empty before any step has finished.
- Playground: edit, export and copy target the view in sight after a plan jump; a link opens on its view and step; a missing target opens the document and says so; the copy notice names where the link opens and what it leaves out; Download Markdown works with an error in the source and returns the source.
- command: `link --view --step` and `open`; an unknown view or step is refused before a link is made; `omitted` lists line, type and reason in text and JSON; `check` lists skipped fences.
- MCP: a document whose requested picture can't be drawn is an error with the findings; the URL and the skipped fences are in `structuredContent`; the link opens the drawn view and step; an ambiguous path is refused with the lines to use; a bare diagram is refused with the fenced text.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | src/layout/engine.mjs, src/source/mermaid/groups.ts, src/source/sequence-commands.ts, src/source/notices.ts, src/source/selection.mjs, tests/layout.test.mjs, tests/large-graphs.test.mjs, tests/sequence-source.test.mjs, tests/mermaid.test.mjs | contracts | tests/reading-order.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-1a | its tests and layout tests pass |
| b | M | src/reader/bootstrap.ts, src/player/controls.ts, src/player/controls.css, src/player/gantt-arrive.ts, src/player/gantt-return.ts, tests/controls.test.mjs, tests/gantt-arrive.test.mjs | contracts, src/reader/session.ts | tests/reader-place.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-1b | its tests and the bundle limits pass |
| c | M | apps/web/playground/index.mjs, apps/web/playground/ui.mjs, apps/web/playground/style.css, apps/web/app.mjs, tests/playground.test.mjs, tests/playground-shell.test.mjs | contracts, apps/web/playground/source.mjs | tests/playground-link.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-1c | its tests pass |
| d | M | apps/cli/src/core/link.ts, apps/cli/src/core/playground.ts, apps/cli/src/core/check.ts, apps/cli/src/core/check-many.ts, apps/cli/src/core/sheet.ts, apps/cli/src/commands/link.ts, apps/cli/src/commands/open.ts, apps/cli/src/errors.ts, apps/cli/src/mcp/, src/author/sheet.ts, src/author/summary.ts, src/author/describe.ts, apps/cli/tests/, apps/cli/e2e/, tests/author.test.mjs | contracts | | gpt-6.3-astra | merged | deliver/complex-systems-1d | its tests, lint and typecheck pass |

Every lane may add cases to the test files it owns and must keep the ones that are there. The repository keeps a case in the file for its subject, so there are no regressions files.

#### Lane a brief

- Goal: draw a flowchart with a cycle from its entry down, and make two warnings say how to fix the source.
- Interface: `options()` in `src/layout/engine.mjs`; `resolveGroups` in `groups.ts`; `settingsFirst` in `sequence-commands.ts`. No signature changes.
- Behavior: add `'elk.layered.cycleBreaking.strategy': 'DEPTH_FIRST'`. This was measured on every example: only regional failover and `platform/shop` change, and both read better. MODEL_ORDER and GREEDY_MODEL_ORDER were tried and are worse, so don't use them. Repeated membership keeps its code and message; its repair becomes "Keep each part in the group it is in first, and write links between groups after the last group." A sequence with late settings lists every misplaced setting's line in the message when there is more than one, points at the first, and the repair names the place: right after `%%@relay 1`, before the first message.
- Entry points: `options()` serves wide, compact, tight, wrapped and quick layouts, and all take the setting. `structure.ts` and `table-engine.ts` have their own and stay as they are.
- Invalid inputs: a graph that is only a cycle, a self-loop, two disconnected cycles: each still lays out, the same way every time.
- Mutations: the setting removed; the setting applied only when `layered`; only the first misplaced setting named.
- Decisions already made: a test that pinned the old place of a part in a cyclic drawing may change when the new drawing reads in order. List each one in your report with the reason. Don't loosen a rule about overlaps, crossings of parts or clipped text.
- Out of scope: new layout options, authors' hints for order, other warnings.
- Done when: `rr t --no-phases tests/reading-order.test.mjs tests/layout.test.mjs tests/large-graphs.test.mjs tests/sequence-source.test.mjs tests/mermaid.test.mjs` and `npm run check` pass.

#### Lane b brief

- Goal: the reader always knows which diagram is in sight, and a focused control is never covered.
- Interface: `enhance` in `src/reader/bootstrap.ts`, used by `session.ts` and `mountArticle`. `current()` and `relay-change` keep their shapes.
- Behavior: after a plan task opens a destination, `current()` is the destination, with its element, path and step. After the return control it is the plan. The scaffold does this for a click, by hearing it in the capture phase in `enhance`, and its tests pass. It must also hold when the destination was already open on that view, when nothing emits `relay-view`. While a control in the map has keyboard focus, the sticky playback panel gives up its place (`position: static`) at phone width and in the tall desktop layout, and takes it back after. An automatic sequence whose path skips messages says "6 of 7 messages on this path" where it says "6 messages" today, and is unchanged otherwise.
- Entry points: `enhance` for a connected root and for a lone figure; `mountArticle` and `mountReader`; pointer, Enter and Space; arrival and return; `controls()` for a fresh mount and a restored checkpoint; both sticky rules in `controls.css`.
- Invalid inputs: a task whose destination isn't on the page leaves the plan current.
- Mutations: the step kept after a replay; the click heard while bubbling again; the change applied in `mountReader` but not `mountArticle`; the CSS applied only at phone width; the total counted from the path instead of the drawing.
- Decisions already made: `current().step` is the step a reader chose for as long as it plays or stays in sight. Once playback has moved anywhere else, by replay, play or scrub, it is the last step that has finished at the moment in sight. So Playground never names a step the reader has left. Send the existing `relay-select` whenever playback comes to rest (pause, end, scrub, a chosen step) with `detail.step`, or with null when no step has finished or the poster is in sight, and let `enhance` set or clear the step. No new event name and no new public option.
- Out of scope: `src/reader/session.ts` (the scaffold did it), Playground, a new panel design.
- Done when: `rr t --no-phases tests/reader-place.test.mjs tests/controls.test.mjs tests/gantt-arrive.test.mjs tests/gantt-return.test.mjs tests/explorer.test.mjs` and `npm run check` pass, and `node scripts/bundles.mjs` stays within its limits after a build.

#### Lane c brief

- Goal: a Playground link opens what the sender was looking at, and Playground says what a link leaves out.
- Interface: `encodeLink(markdown, destination)`, `destinationOf`, `fenceInLink`, `diagramsOf` from `./link`; `skippedIn` from `./markdown`; `reader.update(..., { path, blockIndex, step })`. `open({ markdown, documentId, path, step, fence })` on the Playground is yours to extend.
- Behavior: the link is encoded before the click, as now, and again whenever the view or the chosen step changes (`relay-change`), so the click never waits. Its destination is the view in sight, its fence number, and `current().step`, which lane b keeps in line with what's in sight and announces through `relay-change`. Lane b does that part, so test with a chosen step only. The notice after copying reads "Link copied. It opens on Payments at “Paid”." with only the parts that apply, then "It holds 1 of 3 diagrams. Left out: architecture-beta on line 5, C4Context on line 10." when something is left out, then the existing sentence about long links. A link with a destination opens there, paused. If the view or step isn't in it, the document opens as it would without one and a notice names what's missing. Download Markdown is enabled whenever there is source, and with an error it downloads the raw source.
- Entry points: `actions`, `finish`, `selected`, `active`, `start`, `open`, `setMode`, theme and color redraws, `restore` after Edit this view; `openLink`, `route` and `startDraft` in `app.mjs`; `hashchange` to a second link; `relay preview`, which passes `onSave` and copies a file reference instead of a link.
- Invalid inputs: a hand-edited query with an unknown view, a fence past the end, an empty step.
- Mutations: the destination frozen at the first render; the step dropped when the mode changes; Download still disabled on an error; the count taken from the drawn views instead of the fences.
- Decisions already made: one Copy link button. The address bar keeps the link it was opened with. No choice of theme or layout in the link.
- Out of scope: `src/`, the landing page, new toolbar buttons.
- Done when: `rr t --no-phases tests/playground-link.test.mjs tests/playground.test.mjs tests/playground-shell.test.mjs tests/apps-gantt.test.mjs` passes.

#### Lane d brief

- Goal: every answer from the command and the MCP server says what was drawn, what wasn't, and where the link opens.
- Interface: `linkTo(playground, markdown, findings, destination?)` returns `Result<Link>` with `omitted: Skipped[]` in place of the number. `Summary.skipped` comes from the scaffold, and `Summary` gains `phoneWidth: 328`. `chooseView` picks the view and checks the step for `link`, `open`, `draw_diagram` and `drawView`, so the rules for names live in one place. MCP `structuredContent` for `draw_diagram` is the summary plus `picture: { view: string; line: number; step?: string; layout: 'wide' | 'phone'; drawn: boolean }` and `link?: string`.
- Behavior: `check` and `describe` list each skipped fence as "document:5 skipped architecture-beta. Relay doesn't draw this type." `--json` has the same list. The phone column says the width it was compared with, such as "phone 311 x 420 of 328". `link` and `open` take `--view` and `--step`; the view is a path or `line N`, checked before a link is made. Text output still notes what was left out. `draw_diagram` links to the drawn view and step. When a document problem means the asked-for picture can't be drawn, the result has `isError: true`, the findings, and the summary. When only the browser is missing, it isn't an error, `drawn` is false and the reason stays in the text. A folder check prints a file that has skipped fences even when it has no findings. Tool descriptions say that `line N` works. Text with no fence that parses as one diagram is refused by `check_diagram` and `draw_diagram` with the same text inside a fence; prose without diagrams keeps today's answer.
- Entry points: `check`, `check-many`, `sheet`, `link`, `open`, all MCP tools through `describe` and `summarize`; stdin (`-`) and a file.
- Invalid inputs: `--step` without a story, an empty `--view`, a view inside a skipped fence, a document with only skipped fences.
- Mutations: `omitted` missing from JSON only; a folder check that hides skipped fences; `isError` set when only the browser is missing; the link made without the step.
- Decisions already made: a partial link succeeds. Output keys are added or changed without a version, because nobody uses them yet.
- Out of scope: new MCP tools, configurable phone width, the guides in `docs/`.
- Done when: `rr cli-unit`, `rr t --no-phases tests/author.test.mjs`, `rr cli-e2e e2e/mcp.test.ts`, `npm --prefix apps/cli run lint` and `npm --prefix apps/cli run typecheck` pass.
- Review: `lane`, because `Summary` and the MCP result are public contracts.

### Phase 2: Split a system safely, and follow a connection through it

Scaffold: e48318ee231c88a1694105f209958932192e9521
Tag: complex-systems-build-phase-2

Demo: from a script, `extractParts` moves Shipping, Retry queue and Dead letters of `dense.md` into Dispatch with all boundary links. On a page, select Global traffic manager in `battle.md` and walk to West.
Depends on: phase 1

Extraction keeps every statement it doesn't need to change byte for byte. A chain that mixes moved and unmoved parts is rewritten link by link from the source's own connector text. The new part is declared in the group its parts came from, and links that cross go after the last group. A whole group can be chosen; its title becomes the default name. Identical links without labels merge and are reported. A `%%@kind` line moves with its part. These are refused with the line: any other command, style or class that names a moved part, a moved part with a diagram inside, a mention of a moved part in another view or plan, `linkStyle` with a number, a parent that is embedded, quoted or in a list, and a taken ID. Two links are identical when their ends, direction and connector text are the same and neither has a label, so a solid and a dotted one stay two. Parts from different groups go to the innermost group around all of them, or to none. A link that ends on a chosen group ends on the new part. Choosing every member of a group without the group is refused, with a repair that says to choose the group. An unnamed parent gets a view name. `relabelPart` changes the name everywhere another view restates the same part with the same old name, and leaves a different wording alone. Verification compiles the result and compares every part and link, so a mistake in rewriting is a refusal and never a wrong document.

Following connections: a click, tap or Enter on a part of a still flowchart keeps it and its links at full strength, fades the rest, and lists From and To below the drawing as buttons with each link's label. A button moves to that part, scrolls it into view and keeps the last hop marked. Escape or a click on empty space clears. Selecting is one tab stop, and arrows move between connected parts. A part that opens keeps its Explore button, which covers it, so a click there still opens it. Such a part is reached through the From and To buttons and the arrows, and `src/explorer/` doesn't change. Print and exports don't change.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/author/extract/, tests/extract.test.mjs | contracts, src/author/rename.ts, src/source/mermaid/flowchart.ts | tests/extract.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-2a | extract tests pass |
| b | M | src/author/add-inside.ts, src/author/relabel.ts, src/author/relabel-text.ts, tests/add-inside.test.mjs, tests/relabel.test.mjs | contracts, src/author/rename.ts | tests/add-inside.test.mjs, tests/relabel.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-2b | its tests pass |
| c | M | src/player/trace.ts, src/player/trace.css, src/player/index.ts, src/player/player.css, src/render/routes.ts, src/render/drawing.ts, src/reader/place.ts, scripts/bundles.mjs, tests/trace-controls.test.mjs | contracts, src/explorer/targets.ts | tests/trace.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-2c | its tests and bundle limits pass |

Test cases:
- extract: `dense.md`, Shipping, Retry queue and Dead letters into Dispatch: the overview has Dispatch in Background work with the four crossing links in their directions and labels, the inside has the retry loop, every untouched line is byte for byte the same, and both compile without a new finding. A whole group. A chain with `&` that mixes moved and unmoved parts. Parts from two groups. A labeled parallel link stays, two identical unlabeled ones merge and are reported, solid and dotted stay two. `%%@kind` moves. CRLF, quoted IDs, labels with quotes and brackets. An unnamed parent among other fences. Another diagram right after the parent stays its own.
- extract refuses, with the line: a step, style or class that names a moved part; a moved part with a diagram inside; a plan or another view that names one; numbered `linkStyle`; every part of the view; no part; an unknown part; a taken or malformed ID; a parent in a quote or a list, or embedded; a sequence; every member of a group without the group; a document with an error in that run.
- add inside: each of the five types compiles without a new error; neighbors default to the linked parts and use their IDs; a chosen list; none; an unnamed parent gets a name; a part that already has a diagram is refused; `select` covers the starter text exactly; CRLF.
- relabel: a bracket label, a quoted one, a part written as only its ID, a sequence participant, a state; the copy with the same words in another view follows and a different wording stays; quotes, brackets, `#`, emoji and a line break; empty and over-long names are refused; IDs and links don't change.
- trace: click, tap, Enter and arrows; From and To with labels; the last hop stays marked; Escape and empty space clear; the part scrolls into view at 328 px; a part that opens keeps Explore; mode switch and resize keep the selection; print shows everything at full strength; no trace on a figure with a story, or of another type; nothing extra downloads until a flowchart is mounted.

#### Lane a brief, phase 2

- Goal: move chosen parts of a still flowchart into a diagram of their own, or say exactly what stops it.
- Interface: `extractParts(document, { root, view, parts, into })` in `src/author/extract/index.ts` as in Contracts. `root` and `view` name the parent as `PartName` does. `parts` holds IDs of parts or groups. `into.label` defaults to a chosen group's title, and otherwise to the ID.
- Behavior: the paragraph on extraction above is the rule. `plan.ts` reads the parent's `parseGraph` tree and the parsed view and returns what moves, crosses, merges or refuses. `write.ts` turns that into edits: it keeps whole statements that name no moved part, and for the others writes the unmoved declarations and links back in the same place, in the same group, with the source's own text for each part and connector. The new part and the crossing links go after the last graph statement and before the first command that follows it. The inside starts with the parent's header and direction, declares the moved parts with their own text, keeps moved groups nested as they were, except that a single chosen group's own frame becomes the new view, then its links, then the neighbors by ID only, then `%%@relay 1`, `%%@view <parent>.<id>` and any moved `%%@kind`. It is its own fence, one blank line after the parent's. `verify.ts` compiles and compares: every part of the original is in exactly one place with its label, shape, kind and link address; every link is inside, in the parent, or crossing at both levels with its label, style, ends and direction; every other view means what it did (`meaningOf`). A mismatch is `E_CONFLICT`, "Relay can’t move these parts without changing something else.", with the part or link that differs.
- Entry points: only this function. The command, MCP and Playground call it in phase 3.
- Invalid inputs: the refusals in the test cases. Codes: `E_REFERENCE` for something missing, `E_CONFLICT` for something in the way, `E_UNSUPPORTED` for a type or place it doesn't handle, `E_INPUT` for a malformed request. Each has the range of the exact token.
- Mutations: a crossing link written inside its old group; the return link (Replay) dropped or turned round; an identical link merged although one has a label; the new part declared outside the group; verification skipped.
- Decisions already made: the source's own text is moved, never rebuilt from the model, so shapes and comments on kept lines survive. A comment on a rewritten line is kept above it. No preview mode: the caller has both texts.
- Out of scope: other diagram types, moving steps, undoing an extraction, choosing parts for the author.
- Done when: `rr t --no-phases tests/extract.test.mjs tests/author.test.mjs` and `npm run check` pass.
- Review: `lane`, a public function that rewrites an author's document.

#### Lane b brief, phase 2

- Goal: two small edits a person makes most: put a diagram inside a part, and change a part's name.
- Interface: `addInside(document, part, { type, neighbors? })` with `type` one of flowchart, sequence, state, er, class, and `relabelPart(document, part, label)`, as in Contracts. `part` is a `PartName`.
- Behavior: `addInside` writes a new fence one blank line after the last fence of the parent's own view (its fence), with the starter for the type, `%%@relay 1` and `%%@view <parent>.<part>`. Starters: `part[New part]`; `participant part as New part` and `<first neighbor>->>part: What happens first?` (`part->>part:` without a neighbor); `part : New state`; `part["New table"]`; `class part["New class"]`. If `part` is a neighbor's or the view's ID, use `part2` and so on. Flowcharts and sequences list neighbors by ID only, in source order; the default is every part linked to this one. Other types take none and refuse a non-empty list. `select` is the range of the starter's words in the new Markdown: "New part", "What happens first?" and so on. An unnamed parent gets `%%@relay 1` when it lacks it and `%%@view <name>`, with the name from its title in lower case with hyphens, or `system`, made unique in the document. `relabelPart` replaces the text of the label, or adds one where the part is first declared, spelled so the diagram's language reads back exactly the words asked for. It changes every restatement of the same part with the same old words in the run's other views. The result is compiled and compared with `meaningOf`: only those labels may differ.
- Entry points: parts and groups for `relabelPart`; parts, groups and states that can hold a diagram for `addInside`. `src/markdown/views.mjs` has the rules for which can; use them through a compile and pass its diagnostic on.
- Invalid inputs: an unknown part, a note, a start or end dot, a part with a diagram, a picture or plan, a quoted or listed or embedded parent, a label that is empty or longer than the type allows, a run with an error.
- Mutations: the fence put at the end of the document instead of after the parent; neighbors written with labels; a label with `"` written raw; the copy in the other view left behind; an unrelated part with the same words renamed.
- Decisions already made: the starter is a placeholder the author types over, and says nothing about the system.
- Out of scope: changing shapes, kinds, links or IDs. `renamePart` does IDs.
- Done when: `rr t --no-phases tests/add-inside.test.mjs tests/relabel.test.mjs tests/author.test.mjs` and `npm run check` pass.
- Review: `lane`, public functions that rewrite an author's document.

#### Lane c brief, phase 2

- Goal: a reader follows a system one connection at a time and never loses the thread.
- Interface: `trace(figure, map): { destroy(): void }` in `src/player/trace.ts`, loaded with `import('./trace.js')` from `staticMap` in `src/player/index.ts` for a flowchart without a story, the way `src/explorer/index.ts` loads `camera.js`. A failed download leaves the figure as it is today. `routes.ts` writes `data-from`, `data-to` and, when there is one, `data-label` on each flowchart `data-route` group of a figure with no story, escaped.
- Behavior: the paragraph on following connections above is the rule. The region below the drawing is a labeled group with the part's name and two lists, From and To. A button reads "Ingress West · On failure", or only the name without a label. A link both ways is in both lists. A link that ends on a group names the group, and selecting it marks the group's parts. The unselected fade to 0.24, as `draw.ts` does for a step. Before anything is selected, one quiet button under a drawing with 8 links or more says "Follow a connection" and selects the first part in reading order that nothing leads to, or the first part. On a phone the selected part scrolls to the middle of the map in both directions, and focus stays on the control the reader used, or moves to the same-named place when that control goes. Reduced motion jumps instead of scrolling. A text says the selection to a screen reader once per move. The tests hold the names: a group called by the part's name, lists called From and To, a side without links left out, and `aria-current` on the button that leads back along the last hop. The scaffold already joins `trace.css` into `interactive.css`.
- Entry points: a lone figure and a view in an explorer (it attaches and destroys the player at each visit); the wide and the compact drawing, which swap with the width; mode switches, which replace the figure; `drawsAll`, which must still accept the figure; print; `restore`.
- Invalid inputs: a figure published before this change, without `data-from`: no tracing and no error. A route whose part isn't drawn is skipped.
- Mutations: only the visible drawing of two updated, so a resize loses the selection; Escape clears but leaves the fade; a click on Explore also selects; `trace.ts` in the first download.
- Decisions already made: no single-sided borders, no new colors, words in the page's own type. The style follows `controls.css`. The panel's height may change below the drawing and never moves the drawing.
- Out of scope: figures with a story, sequences, states, tables, classes, tracing in exported SVG files, highlighting on hover.
- Done when: `rr t --no-phases tests/trace.test.mjs tests/explorer.test.mjs tests/browser.test.mjs tests/interactive.test.mjs tests/large-graphs.test.mjs` and `npm run check` pass, and `node scripts/bundles.mjs` stays within its limits after a build. Look at `battle.md` at 1088 and 328 px in both modes and say what you saw.

### Phase 3: The agent and the person use the same tools

Scaffold: 71302e721b49c376d059ffa20f0e60e4a951b231
Tag: complex-systems-build-phase-3

Demo: an agent calls `extract_parts` over MCP and hands over a link. In `relay preview`, the person renames a part, adds a diagram inside another and moves two parts out, undoes one of them and saves.
Depends on: phase 2

One set of edits, three ways in: the command, MCP and a panel in Playground and `relay preview`. The guides for agents (`docs/large-systems.md`, `docs/author-guide.md`, `loop.ts`, `skill.ts`) teach when to split, how to order a drawing for a reader, and which tool does it. I write those, with `Product.md`, `Apps.md`, `DESIGN.md`, `Architecture.md`, `docs/command.md`, `docs/agents.md` and `CHANGELOG.md`.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/commands/, apps/cli/src/core/, apps/cli/src/mcp/, apps/cli/src/cli.ts, apps/cli/src/errors.ts, apps/cli/src/usage.ts | contracts, apps/cli/src/core/rename.ts | apps/cli/tests/edits.test.ts, apps/cli/tests/mcp-edits.test.ts | gpt-6.3-astra | merged | deliver/complex-systems-3a | its tests, lint and typecheck pass |
| b | M | apps/web/playground/, apps/web/preview/, tests/playground-edits-more.test.mjs | contracts, apps/web/playground/source.mjs | tests/playground-edits.test.mjs | gpt-6.3-astra | merged | deliver/complex-systems-3b | its tests pass |

Test cases:
- extract command: writes the file and says what moved, which links cross and what merged; `--json`; `-` prints the document on stdout and the report on stderr; a refusal exits 1 with the line and leaves the file; an unknown view or part; two diagrams of one name need `--line`; `--label` left out takes a group's title.
- add command: writes the file and names the new view, its line and the words to replace; `--neighbors a,b` and `--neighbors none`; an unknown type is a usage error; a part with a diagram is refused.
- MCP: `extract_parts` and `add_diagram_inside` return the document first and a report second, with nothing written anywhere; a refusal is `isError` with the message and the repair; both are read-only tools.
- panel: rename, add inside and move out change the source and the drawing; each is one undo step; keyboard only, start to finish; a click on a part chooses it; a refusal is said in the panel and leaves the source; hidden while one view is edited and disabled while the source has an error; a bare graph; CRLF; a hidden source and a phone; `relay preview` saves the result.

#### Lane a brief, phase 3

- Goal: an agent splits a system with one command or one tool call, and learns exactly what changed.
- Interface: `relay extract <file> <view> --parts a,b --id x [--label "X"] [--line n] [--json]` and `relay add <file> <path.to.part> --type <type> [--neighbors a,b|none] [--line n] [--json]`. MCP tools `extract_parts { markdown, view, parts: string[], id, label?, line? }` and `add_diagram_inside { markdown, part, type, neighbors?: string[], line? }`. They call `extractParts` and `addInside` from `@steamfield/relay/author`.
- Behavior: both read, choose, edit, write and report as `rename` does: `source.replace` for a file, the document on stdout with the report on stderr for `-`. `extract` says "Moved 3 parts into commerce.dispatch.", then one line for each crossing link, "ship → api “Fulfilled” is now dispatch → api.", then one for each merge, "2 links from a to x became one.". `add` says "Added shop.api on line 12. Replace “New part” on line 14.". Lines are the edited document's. JSON is `{ file, view, crossing, merged, edits }` and `{ file, view, line, select: { line, column, text }, edits }`, with `markdown` too for `-`. An MCP answer has two text blocks, the document and then the same report. A missing or shared view name is answered as `chooseView` and `choosePart` do. Tool descriptions say when to use them: `extract_parts` when one drawing holds more than a reader can follow, `add_diagram_inside` to explain what one part does.
- Entry points: `cli.ts`, `usage.ts`, help, `server.ts`, `errors.ts` (one `EditRefused`, exit 1, for both commands).
- Invalid inputs: an empty `--parts`, a view given as `line N`, a part path without a dot, a file that changed since it was read (`source.replace` has this), an unknown type.
- Mutations: the merged links left out of the report; the file written after a refusal; the report on stdout for `-`; lines of the old document in `add`'s report.
- Decisions already made: MCP never writes. No command for a part's shown name: an agent edits that text itself. Parts are split at commas, since a flowchart's ID can't hold one.
- Out of scope: the guides and docs, `rename`, choosing parts for the author.
- Done when: `rr cli-unit` passes, with lint and typecheck.
- Review: `lane`, new commands and tools.

#### Lane b brief, phase 3

- Goal: a person who designs with an agent makes the small changes in the drawing's own terms, without learning the syntax.
- Interface: a new `apps/web/playground/parts.mjs` with the panel and `parts-edit.mjs` with the plain functions, mounted from `index.mjs`. They load `@steamfield/relay/author` when the panel first opens, and call `relabelPart`, `addInside` and `extractParts` on `draft.article.document`.
- Behavior: a button "Edit parts" in the preview's bar opens a panel between that bar and the drawing. It has a list "Part" with the parts and named groups of the view in sight, by name; a field "Name" with "Rename"; "Add a diagram inside" with a list of the five types and "Add"; and, for a flowchart, "Move into its own diagram", which shows the view's parts and groups to tick with a field "Name of the new part" and "Move". The chosen part starts ticked. While the panel is open a click on a part or group in the drawing chooses it. A part that opens keeps its Explore button, and is chosen from the list. The view in sight changes, the panel follows. The new part's ID comes from its name in lower case with hyphens, made unique in the view. After Add the preview shows the new view and the source has the starter words selected. After Rename and Move the view stays. A refusal is said in the panel, message then repair, and the source is untouched.
- Source: each edit is one replacement of the span that changed, made with `document.execCommand('insertText')` so one Undo takes it back, then the usual `change()`. The textarea has to be focused and displayed for that, so when the source is hidden show it for the moment of the edit and put pane, scroll and focus back. If the browser refuses, use `setRangeText`. Line endings go through `preserveLines`. A bare graph stays bare after Rename and becomes fenced Markdown after Add and Move, because it then has two diagrams.
- Entry points: `finish`, `selected`, `relay-change`, `start`, `restore`, `replace` from disk in `relay preview`, theme and mode redraws, `destroy`. `relay preview` has the panel too, and its Save becomes enabled.
- Invalid inputs: an empty name, a name another part has (allowed), a part of a view in a quote or list (refused by the library), no part ticked.
- Following connections: a click on a part of a still flowchart already selects it there and opens the list of its links (`src/player/trace.ts`). Leave that as it is. The panel only listens, so both show the same part.
- Mutations: `value =` in place of `insertText`; the panel left on the view before; the edit made on the text before the last keystroke; the ID not made unique.
- Decisions already made: no dragging, no drawing of links, no editing of IDs, no outline of the document. The panel is hidden while one view is edited alone. No single-sided borders, no new colors. The controls are the ones Playground has.
- Out of scope: `src/`, the landing page, keyboard shortcuts.
- Done when: `rr t --no-phases tests/playground-edits.test.mjs tests/playground.test.mjs tests/playground-shell.test.mjs tests/playground-link.test.mjs tests/playground-canvas.test.mjs` passes.

## Log

- 2026-12-29: DEPTH_FIRST compared with MODEL_ORDER and GREEDY_MODEL_ORDER on every example. Only it fixes regional failover without making another drawing too wide.

- Critique, 8 findings. Applied: skipped fences on `Publication`, one `chooseView`, the step that follows playback, a requested step on a kept figure, the undecided extraction cases, Explore and selection, the undo mechanism, restated names, `check-many`, review marks for phase 2 a and b and phase 3 a. Rejected: moving the command into phase 2, since it would need another lane's unfinished code; a separate review of the scaffold, since phase 1's review covers it before the tag.
- Phase 2 lanes a and b and phase 3 lane a get `Review: lane` in their briefs: they add public functions, commands and tools.
- 1a landed. Accepted: `selection.mjs` added to the lane so late settings name document lines; the geometry snapshot of the cyclic 23-part graph renewed; the platform example needs 824 px where it fitted 688 before, because its event queue now stays above the notifier.
- 1c landed. Accepted: while one view is edited alone, export and copy follow the diagram in sight instead of staying on the edited one; an unnamed diagram with nothing left out keeps the old copy notice.
- 1b landed. Accepted: before a story's first step finishes, `current().step` is undefined, also when the reader chose a later one first. 1d landed after its review, 5 findings, all applied: skipped fences past the limit of 50, the stale sample output, the reason for a missing link, `drawn` split from `draw`, one `skippedLine`.
- Phase 1 review, 4 findings, all applied: a story that plays on no longer becomes the current diagram; VS Code's Markdown preview and its export stopped reading a playing step as a chosen one (`detail.alone` marks a one-step run); `reader.update` takes a step without a view. The gate also asked for: `skippedIn` through `publish/checks` for the reader, the platform page's hash, sample output in two docs, and lines instead of the first match for two diagrams of one name.
- 2026-12-29: Lane 2a's review found 4 problems to fix (a stray box when a moved group had a link to it, a group's direction lost, a comment in a rewritten chain deleted, no test for the check before returning) and lane 2b's found 2 (ER tables and `@{…}` parts). All fixed before landing, with the follow-ups they listed.
- 2026-12-29: The selected part's connections sit in a panel at the bottom of the window. The first version capped the map's height instead, which put a scrolling box inside a scrolling page.
- 2026-12-29: Extracting parts and adding a diagram inside one name an unnamed parent by the same rule, `rootName` in `src/author/edits.ts`.
- Phase 2 review, 6 findings, all applied: the page scrolls whatever pane holds the map and allows for its zoom; the first part to follow has a link; the picture kept during a typo is at full strength; `viewFor` gives all three edits the diagram's own error before a missing part; the selection survives a visit to another view and an edit in VS Code's preview; a new name is trimmed.
- The gate showed that the button for following connections pushed the text below it down by 60 px when its code arrived. The page now keeps that room from the start (`data-follow`, on flowcharts with 8 links or more). The landing page's own highlight leaves clicks and taps to Relay.
- 3a landed. Its review had 5 findings, all applied afterwards: a diagram with an error is named as such and not as missing; the count of moved parts includes those in a group (`Extraction.parts`); `--line` is where the named diagram starts, for `rename` too, not where its run starts; the refusal lists the paths to use; a file with a byte order mark can be edited.
- Trying `relay extract` on `dense.md` showed the new diagram starting at Shipping, with the Event stream that feeds it at the bottom. The link that leads in is now written first, so the drawing starts there. On a phone that drawing is 443 px wide instead of 328 and scrolls, which is worth the order.
- 3b landed. Accepted: a refusal shows in the panel and not in Playground's notice, since that is where the person is looking; the panel takes at most 48% of the preview's height. The rule that a new name of ordinary words needs no quotes moved from the panel to `relabelPart`.
- 2026-12-29: final review (Opus) returned 7 findings, 4 of them blocking, and all 7 held. Undo works while the source is hidden, a new part's ID can't be one of Mermaid's own words, a name keeps its line break, and typing right after Add no longer loses the new diagram. The arrow keys choose a part in the panel, ticks for Move stay while someone looks at other parts, and a name in `@{ label }` keeps its quotes. Using the panel in a browser found two more: a new view now starts at its own part instead of a neighbor, and the connections list is hidden while the panel is open, because it covered the chosen part. Gate 4 had one failure, a page script that didn't load in `agent.spec.ts` on a phone. That file passes alone.
- 2026-12-29: the fix review (Codex, since Claude wrote the fixes) confirmed 5 of 7 and found 2 incomplete and 3 regressions. All are fixed: an error right after Add keeps the way to the new diagram, Undo in a field someone is typing in stays in that field, a name in single quotes can change, and an untouched name keeps its exact text.
- 2026-12-29: a product UX and design review (Codex Astra, asked for by the owner) returned 9 findings, 3 of them blocking. All are applied. The list and the drawing now always mark the same part. Ticks follow the chosen part until someone sets one by hand, and an unfinished move survives a look inside another part. After a move the new part is chosen and in sight, and the panel says what became of the links. A refusal names the part and step, and shows its line. A part that has a diagram offers to open it. The connections list has Clear and takes at most 40% of its pane. `relay preview` keeps a long path on one line. `W_FOLD` suggests shorter names only when they can save enough.

## Follow-ups

- Show what an agent's outside change did in `relay preview`, by part name, and make it an undo step.
