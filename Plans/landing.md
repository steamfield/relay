# Plan: landing page

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-22. Timebox: none. Landing branch: deliver/landing.
Gate: `npm test && npm --prefix apps/landing run verify` (about 150s). Filtered tests: `npm --prefix apps/landing run e2e -- <file>` or `npm --prefix apps/landing run test -- <file>`. Typecheck: `npm --prefix apps/landing run check`.
Runner: plain commands.
Worktree setup: `npm ci && npm run build:web && npm --prefix apps/landing ci`.

## Spec

[RFC 030](../RFCs/030-landing.md) holds the page's message, sections, motion, control rules and acceptance list. This plan says how it gets built. The site starts as a copy of `openchart/site`, cut down to its shell.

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
      demo/run.ts                    one demo's script: play, wait, point, open; hold and stop
      demo/visit.ts                  presses a part, plays the story inside it, comes back
      demo/pointer.ts                the drawn arrow a script moves
      demo/mount.ts                  mounts the explorer and reserves its tallest height
      e2e/support/                   shared test helpers: the base test, diagrams, measurements
      sections/<name>/               one folder per section: markup, script, copy

## Phases

### Phase 1: the checkout story plays and opens itself (MVP)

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
| a | M | apps/landing/, src/explorer/, src/player/, src/publish/, src/core/, src/reader/, tests/ | contracts | | opus | pending | | phase tests pass; run inline |

### Phase 2: the rest of the page

Demo: `npm --prefix apps/landing run dev`
Depends on: phase 1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/sections/scale/, apps/landing/e2e/scale.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | pending | | scale tests pass |
| b | M | apps/landing/src/sections/write/, apps/landing/e2e/write.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | pending | | write tests pass |
| c | M | apps/landing/src/sections/hosts/, apps/landing/src/sections/start/, apps/landing/e2e/hosts.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | pending | | hosts tests pass |
| d | M | apps/landing/src/sections/compare/, apps/landing/e2e/compare.spec.ts | contracts, apps/landing/src/sections/tour/ | | opus | pending | | compare tests pass |

### Phase 3: motion review against the reference sites

Demo: `npm --prefix apps/landing run preview`
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/ | contracts | | opus | pending | | recordings compared; run inline |

## Closing steps, asked for by the owner on 22 December 2026

1. A Codex Astra agent uses the finished page by hand and gives feedback. Address it.
2. Then a `ce:code-reviewer` agent goes closely over `apps/landing`: intuitive, well organized folders and files, mostly Tailwind with very little `style=`, tests that follow `ce:writing-tests`. This is a foundational commit, so no cut corners. Address it.

## Log

- The owner set the page's message on 22 December: Relay improves on Mermaid, with the same syntax. That added the Mermaid and Relay section (lane 2/d) and new copy.
- The owner asked for the hero to enter Payments and come back too. It shares `demo/visit.ts` with the tour.
- Tests follow OpenStudio's site suite: helpers in `e2e/support`, one spec per topic, one case per behavior, `@desktop` for what a phone can't change.
- Playback became a small diagram of the story, because the owner found the slider unlike Relay.
- Explorer gained `open(path)` and publishing gained `width`, each with tests that were seen failing first.

## Follow-ups
