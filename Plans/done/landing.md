# Plan: landing page

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-22. Timebox: none. Landing branch: deliver/landing.
Gate: `npm test && npm --prefix apps/landing run verify` (about 150s). Filtered tests: `PORT_E2E=<lane port> npm --prefix apps/landing run e2e -- <file>` (it tests the build, so build first) or `npm --prefix apps/landing run test -- <file>`. Typecheck: `npm --prefix apps/landing run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build:web && npm --prefix apps/landing ci`.

## Spec

[RFC 030](../../RFCs/030-landing.md) holds the page's message, sections, motion, control rules and acceptance list. This plan says how it gets built. The site starts as a copy of `openchart/site`, cut down to its shell.

In scope: the seven sections, the explorer call and publish width they need, the single-sided borders.
Out of scope: docs site, analytics, consent, search, publishing the package, a domain.
Assumptions:
- Commissioner is the page's typeface. It was used in the offset print mocks.
- There is no docs site, so nothing links to one. The playground ships inside the landing build at `/playground/`.
- Plan critique skipped. RFC 030 was already rebuilt after a critique in this session, which covered product and design rather than code.
- Demos are plain scripts over the real explorer, not the copied 1,400-line demo player. Relay's own controls already pause, scrub and step, so the player would have been a second set. `stage.ts` and `reader-input.ts` are kept from it.
Error model: a diagram that doesn't compile fails the build with its diagnostic. In the browser, a figure that can't mount stays a static drawing and logs one error naming the demo. Motion that can't load leaves the finished state.

## Contracts (scaffold commit)

    apps/landing/src/
      pages/index.astro              section order; wiring only
      layouts/                       document shell, header, footer
      styles/global.css              Tailwind entry: tokens, base, shared utilities
      styles/relay-theme.ts          points Relay's automatic dark rules at the page's theme class
      diagrams/publish.ts            Markdown file to figure HTML and step times, at build time
      diagrams/*.md                  the example systems
      motion/tools.ts                loads and registers GSAP once; nothing under reduced motion
      motion/press.ts                the print-in: outlines draw, plates slip out of register
      demo/stage.ts                  whether a demo is in view and its entrance is over
      demo/reader-input.ts           what counts as the reader taking over
      demo/turns.ts                  which visible demo may play
      demo/run.ts                    one demo's script: wait and animate; hold, stop and replay
      demo/story.ts                  what a script can do to a diagram: open a view, play to a step
      demo/visit.ts                  presses a part, plays the story inside it, comes back
      demo/pointer.ts                the drawn arrow a script moves
      demo/mount.ts                  mounts the explorer and reserves its tallest height
      e2e/support/                   shared test helpers: the base test, diagrams, measurements
      sections/<name>/               one folder per section: markup, script, copy

## Phases

### Phase 1: the checkout story plays and opens itself (MVP)

Tag: landing-phase-1
Demo: `npm --prefix apps/landing run dev`
Test cases:
- Untouched, the hero reaches "The order closes" and the tour ends at the top level on the same step.
- The tour opens Payments and shows the waiting charge, then returns to the moment it left.
- Neither demo moves focus or scrolls the page. Nothing below a demo moves while it plays.
- A press during the tour stops it and does what was pressed, including while the camera moves.
- A demo scrolled away holds, and continues when it is back in view.
- Replay runs the tour again. Choosing a beat shows that moment.
- Reduced motion, at load and switched on partway: finished state, step buttons and parts still work.
- With scripts off, headings, text and drawings are all there.
- No sideways scroll, and no diagram text under 12 px, from 360 to 1440 px.
- The whole hero diagram shows at 1440 by 900 and 1024 by 768.
- axe is clean in light, dark and reduced motion.
- The theme button recolors the diagrams.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/, src/explorer/, src/player/, src/publish/, src/core/, src/reader/, tests/ | contracts | | opus | merged | | phase tests pass; run inline |

### Phase 2: the rest of the page

Demo: `npm --prefix apps/landing run dev`
Depends on: phase 1
Scaffold: ca9498a
Tag: landing-phase-2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/sections/scale/, apps/landing/e2e/scale.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | merged | deliver/landing-2a | scale tests pass |
| b | M | apps/landing/src/sections/write/, apps/landing/e2e/write.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | merged | deliver/landing-2b | write tests pass |
| c | M | apps/landing/src/sections/hosts/, apps/landing/src/sections/start/, apps/landing/e2e/hosts.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | merged | deliver/landing-2c | hosts tests pass |
| d | M | apps/landing/src/sections/compare/, apps/landing/e2e/compare.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | merged | deliver/landing-2d | compare tests pass |

#### Lane briefs

Shared by every lane:
- Markup is one `.astro` file per section, styled with Tailwind utilities and the tokens and utilities in `styles/global.css`. No `<style>` block and no `style=` attribute, except a value the script computes at runtime. Behavior is TypeScript beside it. No React.
- Every self-playing part goes through `createDemo` in `demo/run.ts`, so it plays once, holds off screen, takes turns with the other demos and stops on the reader's first press. It never waits for a choice, moves focus or scrolls the page. Its `finish` leaves the result a reader would have seen.
- Without scripts and under reduced motion the section shows its finished state, and its controls that work without motion still work.
- Nothing below the section moves while it plays. No sideways page scroll from 360 to 1440 px. No diagram text under 12 px.
- Sections match the tour's heading size, spacing and grid. No eyebrow labels, single-sided borders, pills, cards in threes, tinted rounded panels or decorative mono.
- Use the copy in the brief. Where more words are needed, write them plainly: say what the thing does. No slogans, questions, wordplay or "not X but Y".
- Tests: one spec per section, one case per behavior in the brief, helpers from `e2e/support`. No case for something another spec covers: `access.spec.ts` runs axe over the whole page and `fit.spec.ts` checks widths. Tag `@desktop` what a phone can't change.
- The lane builds its section with a page of its own while it works: `src/pages/index.astro` is the integrator's. Develop against a temporary `src/pages/<name>-draft.astro` and point the spec at `/` before reporting; delete the draft page. The integrator wires the section in and runs the spec there.

**2/a scale.** `sections/scale/`: `Scale.astro`, `scale.ts`, `links.ts`. Heading "It works for large systems too". Text: "This shop has 23 parts. Orders has a diagram inside it, and Payment client, inside Orders, has one of its own. Point at a part to see what it connects to." The diagram is `Examples/platform.md`, published at the section's width. It prints in when it is seen, top to bottom by rank, in about 1.2 s, then stops. Pointing at a part, or focusing the control on it, lights the part, its links and the parts at their other ends and quiets the rest; leaving clears it. The highlight follows into opened views and never stays on after a view change. It must not fight the player's or explorer's own state. If the drawing needs more width than a phone has, it scrolls inside its own box, which is focusable and labeled.
Cases: prints in and ends complete; pointing at Orders lights exactly its links and neighbors, and leaving clears them; Orders opens, then Payment client opens, and Back returns twice.

**2/b write.** `sections/write/`: `Write.astro`, `write.ts`, `revisions.ts`, `editor.ts`, `compile.ts`. Heading "Write it yourself, or ask an agent". Text: "A Relay diagram is a Mermaid flowchart with a few extra lines. Each line says one thing about the system: what a part is, what gets sent, or how a step ends." A file editor sits beside its diagram. The demonstration is an agent's session on the checkout file: a short request ("Show what happens when the bank times out"), then three edits, each typed into the file while the diagram changes after it: the plain flowchart; what each part is (`%%@kind`); the story (`%%@step`, `%%@send`, `%%@state`), which then plays once. Revisions are data in `revisions.ts` and each one's diagram is published at build time, so the demonstration needs no compiler. New lines are marked as they arrive. Parts keep their identity between revisions: a part that moves glides (GSAP Flip), and a new color prints in. When it ends or the reader takes over, the file is a real `<textarea>` with a label. The first focus loads the compiler with a dynamic import, and edits redraw the diagram after a short pause. An edit that doesn't compile keeps the last good drawing and shows Relay's message and repair, with its line. Buttons choose any of the three revisions, and "Copy file" copies the text and says so.
Cases: the session ends with the finished file and its diagram; renaming a part in the file renames it in the drawing; a broken line keeps the drawing and names the line, and fixing it clears the message; the compiler is not requested before the editor is focused; Copy puts the whole file on the clipboard.

**2/c hosts and start.** `sections/hosts/`: `Hosts.astro`, `hosts.ts`, `hosts-list.ts`; `sections/start/Start.astro`. Heading "Where it works". Text: "The diagram stays in your Markdown file. Each place shows as much of it as it can." Four choices for one file (the checkout): a docs site (live Relay, plays and opens), VS Code (the preview beside the source), GitHub (Mermaid's drawing, from `diagrams/checkout.mermaid.svg`, because GitHub ignores Relay's lines), and an SVG file (a still of one step). It is a tab list with arrow keys. Each choice says in one line what it keeps, and shows it in a plain frame that suggests the place without copying its brand. Check each claim against `Apps.md`, `README.md` and `apps/vscode`. Without scripts all four show in order. Changing the choice moves nothing below it. Start: heading "Try it with your own diagram", text "Paste a Mermaid flowchart into the playground and see it drawn. It runs in your browser, so the diagram stays on your computer.", one button "Open the playground", and no install command, because the package isn't published.
Cases: each choice shows its own rendering and what it keeps, by click and by arrow key; without scripts all four are there; Start opens the playground.

**2/d compare.** `sections/compare/`: `Compare.astro`, `compare.ts`, `morph.ts`. Heading "The same file, drawn by Mermaid and by Relay". Text: "Both drawings come from the same lines of Markdown. Mermaid skips the lines it doesn't know, so the file keeps working everywhere Mermaid does." The file is shown beside or under the drawing, with Relay's lines set apart from Mermaid's. Mermaid's own drawing (`diagrams/checkout.mermaid.svg`, inlined, on a white sheet in both themes) shows first for about 1.5 s. Then each part travels from where Mermaid put it to where Relay puts it, its outline and label changing on the way, the links redraw, and Relay's colors print in: about 1.5 s. A two-way switch, "Mermaid" and "Relay", goes back and forth with the same movement, and can be pressed while it is moving. The Mermaid drawing is never altered to look worse than it is. Both drawings have a text alternative, and only the one showing is exposed.
Cases: it goes from Mermaid's drawing to Relay's by itself; the switch shows either one, including when pressed during the movement; under reduced motion the switch swaps at once.

### Phase 3: motion review against the reference sites

Tag: landing-phase-3
Demo: `npm --prefix apps/landing run preview`
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/ | contracts | | opus | merged | | recordings compared; run inline |

## Closing steps, asked for by the owner on 22 December 2026

1. A Codex Astra agent uses the finished page by hand and gives feedback. Address it.
2. Then a `ce:code-reviewer` agent goes closely over `apps/landing`: intuitive, well organized folders and files, mostly Tailwind with very little `style=`, tests that follow `ce:writing-tests`. This is a foundational commit, so no cut corners. Address it.

## Log

- The owner set the page's message on 22 December: Relay improves on Mermaid, with the same syntax. That added the Mermaid and Relay section (lane 2/d) and new copy.
- The owner asked for the hero to enter Payments and come back too. It shares `demo/visit.ts` with the tour.
- Tests follow OpenStudio's site suite: helpers in `e2e/support`, one spec per topic, one case per behavior, `@desktop` for what a phone can't change.
- Playback became a small diagram of the story, because the owner found the slider unlike Relay.
- Phase 1 review: eight findings, all fixed. Takeover works before GSAP loads and by touch drag, heights are measured on a copy at every width, and Relay plays while its drawing alone is on screen. Demos are `run.ts` (any script) plus `story.ts` (a diagram's story).
- React was dropped. The writing section is plain TypeScript like the rest.
- The pilot's recovery pages were stale since the offset color, hidden by a skip when `npm run pilot:tools` hasn't run. Rebuilt.
- Explorer gained `open(path)` and publishing gained `width`, each with tests that were seen failing first.
- Phase 2 review: five findings, all fixed with a test each. The shared e2e `test` now fails on console warnings too, which is how GSAP reports a bad tween.
- Phase 3, side by side at 1440 px with the built OpenChart and OpenStudio sites: Relay's page held 17 ms a frame on every screen, theirs peaked at 100 to 233 ms in places. "Where it works" was the one section that waited for a choice, so it now goes through its four places once. ScrollTrigger was unused and is gone.
- Hands-on test by Codex Astra: ten findings, nine fixed. The hero's Replay plays the whole demonstration; playback runs on through a script's rests, so nothing says Paused; a view opens in its parent's height, so the controls stay put; a moment chosen in the tour brings an offscreen diagram back; Mermaid's drawings fit a phone; the writing demo waits until its drawing is in view; a hero whose script never arrives shows its drawing. Relay's own preview now shows the time of the moment it draws. Partly addressed: the large system still scrolls inside its box on a phone, with a line that says so, because fitting 23 parts would put the text under 12 px.
- Closing reviews, correctness and structure: every finding addressed, in two commits. Watch again and Replay bring their diagram into view, keyboard focus survives a view the script opens, and Tab into a demo hands it over. CI now builds and tests the page. Relay's stylesheets sit in a cascade layer under the page's own, the writing section is split into its file and its drawing, and one module (`demo/reserve.ts`) owns the measured heights. Full-page screenshots before and after the restructuring, in both themes at three widths, differ only in the last heading, which now fits one line, and in dark-mode borders and grounds by a few levels.
- Fix review: 18 of 19 findings confirmed fixed. Two corrections: a replayed hero keeps its camera zoom, because focus now goes to the view's title as it does when a reader opens a part, and Tab takes a demo over from wherever it arrives.
- Large systems, redrawn at Riley's request: `apps/landing/src/diagrams/shop.md` replaces `Examples/platform.md`, which stays as the library's layout fixture. The overview has ten parts, and the website, mobile app, front door, accounts, orders, catalog, background work and reporting each open, with 14 diagrams inside in all. Every drawing fits its column from a phone up, so the scroll box, its "Drag the drawing" line and the link-label highlighting are gone.

## Follow-ups
