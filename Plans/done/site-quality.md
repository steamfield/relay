# Plan: site quality

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 24 December 2026. Timebox: none. Landing branch: deliver/site-quality.
Gate: `rr verify && rr cli && rr landing` (about 3 min, 20 s and 6 min). Filtered tests: `rr page e2e/<file>.spec.ts` for the site, which also runs its unit tests, and `rr t tests/<file>.test.mjs` for the library's and guides'. Typecheck: `npm --prefix apps/landing run check`.
Runner: `rr` on the `prod` host for tests. Builds and typechecks run locally.
Worktree setup: `npm ci --no-audit --no-fund --silent && npm --prefix apps/cli ci --no-audit --no-fund --silent && npm --prefix apps/landing ci --no-audit --no-fund --silent && npm run build:web --silent && node apps/cli/build.mjs`.

## Spec

Bring Relay's site up to the owner's other sites (OpenStudio, Decks, rr) before launch. The readers are engineers who arrive from a post: the landing page has to show the product working, and the docs have to let them try it.

In scope, settled with the owner on 24 December 2026:

- Already on the branch: Edit buttons on the docs' examples, and the landing section with eleven kinds of diagram and a pointer that demonstrates it.
- Header that stays on screen, with a main button and a GitHub star. A fuller footer. A privacy page.
- Landing page: no mostly empty panel under the GitHub tab, and no code column twice as tall as the drawing beside it.
- Docs home that opens with a playable drawing. Search across the docs.
- A live example in each of the six guides without a drawing: colors, agents, publish, render, reader, vscode. Colors gets a color picker that recolors a drawing, agents gets the agent demo.
- An agent demo from `@steamfield/ui` in "Write it yourself, or ask an agent": the agent writes a diagram, Relay's check finds a mistake, the agent fixes it, and the drawing follows.
- A pointer that changes the diagram's colors on the landing page.

Out of scope: deploying, tagging and publishing (they stay in [public-release.md](../public-release.md), phase 4), a blog, a copy-page button, new diagram features, changes to Relay's layout or to `src/`, analytics events beyond the four there are, the VS Code Marketplace.

Assumptions the owner can override:

- React comes to the site for the agent demo only, loaded when it is near. `@steamfield/ui` has no version of that component without a framework.
- The star button has no count until the build knows of 100 stars, and never asks GitHub from the reader's browser, so the privacy page has less to say.
- Search is Pagefind, as on OpenStudio. It runs in the browser from files on this site.
- The guides stay ordinary Markdown on GitHub and npm. A live example that isn't a `mermaid` fence is an HTML comment there.

Error model: at build time, an example that doesn't compile, a demo name nobody knows and a search index that can't be written stop the build with a message that names the file. In the browser, a piece that fails to load is logged once with what it is, and the page keeps the still drawing or text it was published with. A failure the reader caused (a color with too little contrast, a broken line) is shown in Relay's own words with its repair. Nothing is swallowed. The `test` in `e2e/support/test` fails any page that logs.

Design rules, for every lane: `DESIGN.md`, and the owner's taste. No left bars, bottom rules, brackets, dividers or eyebrow labels. No pill shapes, no gradients, no drawn browser windows. One main button style. Relay's colors come only from its theme utilities. Copy is plain: headings name the topic, a paragraph leads with its fact, and nothing implies that a diagram plays without added steps (the owner's request of 24 December 2026). A drawing on a first screen shows with the first paint and never waits for a script. Every movement has a still end state for reduced motion, and everything readable is there without scripts. Phone width 320 to 390 is as important as desktop.

## Contracts (scaffold commit)

Phase 1 adds no shared types. The header is 4rem tall and `global.css` holds that as `--header-height`, with `scroll-padding-top` on `html`. Everything sticky on the page uses `top-(--header-height)` or more.

Phase 2's scaffold adds:

    apps/landing/src/
      docs/demos.ts                 which guide holds which demo, and the check that its comment is in the file; pure
      components/docs/DocsBody.astro  puts a page's demo where its `<!-- demo: name -->` comment stands
      pages/docs/[id].astro         gives DocsBody the demo component of the page; wiring only
      live/compile.ts               takes `colors`, and returns Relay's warnings beside the drawing
      search/                       lane a
      colors/ColorsDemo.astro       lane b
      reader-demo/ReaderDemo.astro  lane c
      agent/AgentDemo.astro         lane d

A demo is an Astro component with its own `<script>`, so what it shows without scripts is what it renders at build time. A guide with no comment for its demo, a comment with an unknown name, and two comments stop the build and name the file. The scaffold also adds `pagefind`, `react`, `react-dom`, `@astrojs/react` and their types, with `astro.config.mjs` registering what they need.

## Phases

### Phase 1: the frame, and the two weak panels

Demo: the site served from this branch, any page: scroll, use the header, open /privacy/. On the landing page, let "Where it works" go through its four places.
Scaffold: f1a3995cb305aa6bb957064356297309ee49b4d7
Tag: site-quality-phase-1

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/layouts/SiteHeader.astro, apps/landing/src/layouts/BaseLayout.astro, apps/landing/src/layouts/DocsLayout.astro, apps/landing/src/layouts/theme-toggle.ts, apps/landing/src/styles/global.css, apps/landing/src/styles/docs.css, apps/landing/src/dom/in-view.ts, apps/landing/src/dom/in-view.test.ts, apps/landing/src/components/GitHubStar.astro, apps/landing/src/components/Button.astro, apps/landing/src/components/docs/PageOutline.astro, apps/landing/src/components/docs/PageList.astro, apps/landing/e2e/header.spec.ts, apps/landing/e2e/access.spec.ts | DESIGN.md, apps/landing/README.md | | opus | merged | deliver/site-quality-1a | header, docs and access specs pass |
| b | M | apps/landing/src/sections/hosts/, apps/landing/src/sections/compare/, apps/landing/src/diagrams/, apps/landing/scripts/mermaid.mjs, apps/landing/e2e/hosts.spec.ts, apps/landing/e2e/compare.spec.ts | DESIGN.md, apps/landing/README.md | | opus | merged | deliver/site-quality-1b | hosts and compare specs pass |
| c | S | apps/landing/src/layouts/SiteFooter.astro, apps/landing/src/pages/privacy.astro, apps/landing/src/site.ts, apps/landing/e2e/privacy.spec.ts | DESIGN.md, apps/landing/src/analytics/ | | opus | merged | deliver/site-quality-1c | privacy spec passes |
| d | M | apps/landing/src/pages/docs/index.astro, apps/landing/src/components/docs/home/, apps/landing/e2e/docs.spec.ts, apps/landing/e2e/guides.spec.ts, docs/publish.md, docs/render.md, docs/vscode.md | DESIGN.md, apps/landing/src/components/docs/play-figures.ts | | opus | merged | deliver/site-quality-1d | docs and guides specs and the root docs tests pass |

#### Lane a brief

- Goal: a header that stays on screen, and nothing that ends up under it.
- Interface: `--header-height: 4rem` in `global.css`. `GitHubStar.astro` is a link to `site.repo` built from `@steamfield/ui/github-star` (its styles and `starButtonState`), without `enhanceStarButtons`.
- Behavior:
  - The header sticks to the top on every page at every width, on the page's paper so nothing shows through, above the page's own layers (the demo pointer is `z-10`). It has no line under it. If it needs separation once the page has scrolled, use a soft shadow or a slightly different ground, not a border.
  - It holds the name, Docs, Playground, the star, the theme button and one main button, "Get started", to `/docs/getting-started/`. Below about 640 px the main button is left out, and the star is its mark alone with a full accessible name. Nothing wraps or scrolls sideways at 320 px, and every target is at least 44 px high on a touch screen.
  - The link for the part of the site you are in has `aria-current` ("page" or "true") and looks it.
  - A link to a heading, a skip link and every `bringIntoView` land below the header. `enoughInView` and `shareToShow` keep their rule; `bringIntoView` counts only what shows below the header.
  - The docs' sticky lists start below the header and end at the bottom of the window.
- Entry points: `BaseLayout` (all pages), `DocsLayout`'s two rails, `docs.css` heading margins, `bringIntoView` callers (don't edit them), the 404 page.
- Invalid inputs: JavaScript off (the header still sticks, the theme button stays hidden), a 320 px page, 200% zoom, forced colors.
- Mutations: `sticky` removed from the header; `scroll-padding-top` set to 0; the main button shown at 320 px.
- Decisions already made: no star count and no request to GitHub. The sections' own `xl:top-8` in Compare belongs to lane b.
- Out of scope: the footer (lane c), search (phase 2 adds its button to the header, so leave room for one 44 px control), a phone menu, any section of the landing page.
- Done when: `rr page e2e/header.spec.ts e2e/docs.spec.ts e2e/access.spec.ts e2e/demos.spec.ts` passes and the typecheck is clean. You wrote `e2e/header.spec.ts` for the behavior above.

#### Lane b brief

- Goal: the comparison and "Where it works" have no large empty areas while they play by themselves or after.
- Interface: none shared.
- Behavior:
  - Hosts: while the four places change by themselves they share one height, so nothing below moves. Keep that. The GitHub panel must earn it: show the whole of `checkout.md` as GitHub shows it, with the file's second diagram (Payments, from the same Markdown) under the first, drawn by Mermaid through `npm run mermaid` in both themes. If the file has no words around its diagrams, one short sentence each is fine, taken from what the file is about. Do the same check for the VS Code and SVG panels. At 1440 px no panel has an empty area at its end taller than about 120 px while they play by themselves.
  - Once the reader picks a place it has its own height, as now.
  - Compare: at 1280 px and wider the listing is about as tall as the drawing beside it. The Mermaid lines all show. Relay's lines show the first few steps, then a button "Show all N lines" (N counted from the file) opens the rest, and "Show fewer lines" closes them. It has `aria-expanded` and keeps focus. Without scripts all lines show and there is no button. The same goes for the sequence example, whose Relay lines stand between Mermaid's, so there it folds everything after the first messages.
  - The two examples share one grid cell, and the one out of sight still takes up its height. An example folds its lines again when the reader puts it away, so choosing the other never leaves an empty area under it.
  - Opening the lines moves nothing above them, and the drawing stays beside them as you scroll, below the 4rem header: `xl:top-8` becomes `xl:top-[calc(var(--header-height)+1rem)]` with a fallback of 4rem.
  - The demo that goes from Mermaid's drawing to Relay's and the switches work as before.
- Entry points: `hosts.ts` `choose`, `goTo`, `finish`, reduced motion, no scripts; `compare.ts` switches between examples, a resize, and a theme change.
- Invalid inputs: the reader opens the lines, changes the example (the height is the other example's own) and comes back (folded); a window going from phone to desktop with the lines open.
- Mutations: the second diagram missing from the GitHub panel; the button's N hard-coded wrong; the button shown without scripts; the open lines folding on a switch of who drew it; the lines staying open when their example is put away.
- Decisions already made: the listing folds instead of scrolling in a box of its own.
- Out of scope: colors of the docs site panel and its switch (phase 2), new places, the wording of the four descriptions.
- Done when: `rr page e2e/hosts.spec.ts e2e/compare.spec.ts` passes with cases for the above, and the typecheck is clean. Look at both sections at 1440, 1280, 768 and 390 px in both themes before you report.

#### Lane c brief

- Goal: a footer that helps, and a page that says what the site records.
- Interface: `/privacy/` is `src/pages/privacy.astro` in `BaseLayout`.
- Behavior:
  - The footer has the name with one plain sentence about Relay, then links in named groups: product (Docs, Playground, npm), project (GitHub, changelog, MIT license, report a problem), site (Privacy). No divider lines.
  - `/privacy/`: read `src/analytics/` and `public/_headers` first and describe only what they do. In plain words: which events are sent to PostHog, that nothing is stored on the reader's device for it, what is cut from addresses, that Playground and Read send nothing and keep a diagram in the browser, that the theme choice is kept in `localStorage`, that Cloudflare serves the site and sees requests, and that a question can go to a GitHub issue. Where a fact depends on PostHog's or Cloudflare's own settings and not on this code, don't state it. It is in the sitemap and has a canonical address.
- Entry points: `BaseLayout` renders the footer on every page, the 404 page included. `src/analytics/clicks.ts` counts links in a `footer`, so keep the element.
- Invalid inputs: JavaScript off; a 320 px page, where every link stays easy to hit (`docs.spec.ts` has that test, which you may run but not edit).
- Mutations: Privacy left out of the footer; the page left out of the sitemap; an event renamed in `events.ts` without the page following (derive the list of events from `events.ts` so it can't drift).
- Out of scope: the header, a consent banner, terms of service.
- Done when: `rr page e2e/privacy.spec.ts e2e/analytics.spec.ts e2e/docs.spec.ts` passes and the typecheck is clean.

#### Lane d brief

- Goal: the docs home and three guides show the product instead of only describing it.
- Behavior: the docs home opens with a short sentence, a playable drawing, and a link to Get started, then the list of pages it has now, easier to scan. The drawing is compiled at build time with `publish` and mounted as the site's other drawings are; it holds its room, so mounting moves nothing below it. `publish.md`, `render.md` and `vscode.md` each get one `mermaid` fence where it helps the text around it: the result of the build in publish, the drawing the code writes in render, and in vscode a diagram to edit, the same thing the extension does as you type. The site draws them and adds Edit by itself, and GitHub draws them too. The words around a fence have to be true on GitHub and npm as well, where there is no Edit button.
- Entry points: the docs home without scripts and under reduced motion; the fences in the text exports (`/docs/<id>.md`, `llms-full.txt`); the npm copy of the guides.
- Invalid inputs: the player failing to load on the docs home (the still stays, logged once).
- Mutations: the docs home's drawing not mounted; a guide's fence that doesn't compile.
- Watch: `docs.spec.ts` counts the list items in `main` on the docs home, and a story's steps are list items. Make that test about the list of pages by its name. "only a page with diagrams loads Relay's player" may need another page without diagrams.
- Out of scope: rewriting the guides, new pages, `limits.md`, `reader.md`, `colors.md`, `agents.md`.
- Done when: `rr page e2e/guides.spec.ts e2e/docs.spec.ts e2e/live-examples.spec.ts` and `rr t tests/docs.test.mjs tests/guides.test.mjs tests/docs-regressions.test.mjs tests/guides-regressions.test.mjs` pass, and the typecheck is clean.

### Phase 2: docs you can try

Tag: site-quality-phase-2
Demo: ⌘K finds "contrast"; each of the six guides has something to use.
Depends on: phase 1
Scaffold: 7080f8fdbb30023501e4ba5808a7367fc4ce3223

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/landing/src/search/, apps/landing/src/layouts/, apps/landing/src/integrations/, apps/landing/src/styles/search.css, apps/landing/e2e/search.spec.ts | contracts, apps/landing/src/docs/pages.ts | | opus | merged | deliver/site-quality-2a | search spec passes |
| b | M | apps/landing/src/colors/, apps/landing/src/sections/hosts/, apps/landing/e2e/colors.spec.ts, apps/landing/e2e/hosts.spec.ts, docs/colors.md | contracts, apps/landing/src/live/live-compile.ts | | opus | merged | deliver/site-quality-2b | colors and hosts specs pass |
| c | M | apps/landing/src/reader-demo/, apps/landing/e2e/reader-demo.spec.ts, docs/reader.md | contracts, apps/landing/src/components/docs/live-example.ts | | opus | merged | deliver/site-quality-2c | reader-demo spec and the root docs tests pass |
| d | M | apps/landing/src/agent/, apps/landing/e2e/agent.spec.ts, tests/agent-session.test.mjs, docs/agents.md | contracts, apps/landing/src/live/drawing-view.ts | | opus | merged | deliver/site-quality-2d | agent spec passes |

#### Lane a brief (phase 2)

- Goal: someone who knows a word finds its page and section from anywhere on the site.
- Behavior: a Search button in the header (44 px, its mark alone on a phone) opens a dialog; ⌘K, Ctrl+K and `/` open it too, `/` not while typing. Results come from Pagefind over the docs articles, grouped by page with their matching sections, linking to the heading. Arrow keys, Enter, Escape and a pointer work, with the combobox pattern. The words found are marked. "No results for …" offers the docs home. The index loads on first use, never before. Hidden until scripts run.
- Entry points: every page through `BaseLayout`; the index covers `/docs/<id>/` only; code listings count; the page lists, outline and the editor's text don't.
- Invalid inputs: an empty query, only spaces, HTML in the query, a query typed faster than results come (the last one wins), the index failing to load (say so and offer to try again).
- Mutations: results from the older query replacing the newer; Escape leaving focus on the page body; the index requested on page load; markup in a query rendered as HTML.
- Pattern: OpenStudio's `~/Projects/openstudio/apps/site/src/components/search`, `src/lib/search` and `src/scripts/search*.ts`. Read it, keep only what this site needs.
- Out of scope: a search page, analytics on searches.
- Done when: `rr page e2e/search.spec.ts e2e/header.spec.ts e2e/access.spec.ts` passes and the typecheck is clean.

#### Lane b brief (phase 2)

- Goal: a reader sees their own colors on a diagram in seconds.
- Interface: `src/colors/ColorsDemo.astro`, placed in `colors.md` by its comment. `compile` in `src/live/compile.ts` takes `colors` and returns `warnings`.
- Behavior: in the colors guide, a drawing with a client, a store, a queue and a waiting part. Beside it a few ready palettes and a control each for `action`, `store`, `later` and `line`. A change recolors the drawing at once by Relay's published variables or a recompile, whichever is right for derived shades, and prints the `colors` object to pass, with a Copy button. `action` and `line` are the two that can be hard to read: a `W_CONTRAST` warning shows Relay's own sentence and repair, and names the theme it is about. The printed object always sets the same roles in light and dark, so `W_COLORS` never comes up; if a role changes in one theme, the other gets the value the reader had there, or Relay's own. Reset. It follows the page's light and dark theme and edits the colors of the theme on screen, and says which that is.
- On the landing page, the "Docs site" place gets the same ready palettes in place of its two-way switch ("Relay's" is one of them), and the demo there has the pointer (`src/demo/pointer.ts`) press two of them, so the whole diagram changes color, before the places go on. A story that is playing goes on playing, as the test there says.
- Entry points: pick, type, reset, theme change, reduced motion, no scripts (the guide shows the still drawing and its text; the landing panel shows the site's colors). `Switch.astro` takes two choices and Compare uses it, so the palettes get a control of their own in `src/colors/`.
- Invalid inputs: a color input cleared or half typed; a palette picked while the compiler loads; the compiler failing to load.
- Mutations: the theme change keeping the other theme's colors; the printed object missing a changed role; the warning never clearing.
- Out of scope: fonts, all ten roles, saving a palette, Playground's own Colors panel.
- Done when: `rr page e2e/colors.spec.ts e2e/hosts.spec.ts` and `rr t tests/guides.test.mjs tests/docs.test.mjs` pass, and the typecheck is clean.

#### Lane c brief (phase 2)

- Goal: a reader of "Show Markdown in an app" sees the reader itself at work.
- Interface: `src/reader-demo/ReaderDemo.astro`, placed in `reader.md` by its comment.
- Behavior: a small Markdown document (a heading, a sentence, a list, one diagram with a story) in the site's editor box, and the real `mountReader` from `@steamfield/relay/reader` showing it, updated as you type after a short pause. It follows the page's theme. Its code loads when the reader is near. Use the worker if the site's build can make one, otherwise leave it out, as the guide says is allowed. Without scripts the page shows the same document published at build time.
- Entry points: load, typing, a theme change, leaving the page (`destroy`).
- Invalid inputs: Markdown with a broken diagram (the reader shows its own error in place); an emptied editor; HTML in the Markdown (escaped); updates that overlap: `update` answers `E_CANCELLED` for the one that was replaced, which isn't a failure and isn't logged or shown. `E_RUNTIME`, code that didn't load, is logged once and shown in a sentence.
- Mutations: `update` never called; `E_CANCELLED` treated as a failure; the published document left on the page beside the live one.
- Out of scope: opening files, Playground's Read page, the other guides.
- Done when: `rr page e2e/reader-demo.spec.ts` and `rr t tests/docs.test.mjs tests/guides.test.mjs` pass, and the typecheck is clean.

#### Lane d brief (phase 2)

- Goal: show an agent drawing with Relay, being told about its mistake, and fixing it.
- Interface: `src/agent/AgentDemo.astro` renders the whole demo and is placed in `agents.md` by its comment and on the landing page in phase 3, so it takes `layout: "wide" | "stacked"` and an `id` prefix. `src/agent/AgentSession.tsx` is the React island in it, with the finished drawing as its server-rendered child. `src/agent/session.ts` exports `session`: the `DemoScript` for `@steamfield/ui/react/agent-demo` and, for each tool call that leaves the file changed, the file's Markdown. `session.ts` imports nothing from Astro or Vite, so a Node test can read it.
- Behavior: the request is "Show what happens when the bank times out" on the page's checkout. The agent writes `docs/checkout.md`, runs `npx relay check docs/checkout.md`, gets the command's real answer, `E_REFERENCE Unknown node banks.` with its repair and line, edits that line, checks again, gets the real sizes, and replies in one or two sentences. Then one more turn from the reader, such as "Make the waiting part clearer", with its own edit. The transcript is at one side and the live drawing at the other, stacked on a phone and in the docs' 768 px column. The drawing changes when a call finishes, through `createDrawingView`, and jumping back brings the earlier drawing. While the check fails the drawing keeps its last good version or an empty sheet, and the transcript shows the error.
- What the command prints in the transcript is checked by `tests/agent-session.test.mjs` in the repository root, where `rr t` and `rr verify` build the command first. It runs `dist/cli/relay.js` on the same Markdown, so the transcript can't drift. Drawings are made at build time; the compiler doesn't load for this demo.
- Plays once in view, holds offscreen, has the component's own controls, shows the finished session under reduced motion and without scripts. Take turns with the page's other demos through `src/demo/turns.ts`.
- Pattern: `~/Projects/openstudio/apps/site/src/components/landing/agents/`. Restyle it with Relay's theme through the `--sf-*` tokens; it must look like this page.
- Invalid inputs: React failing to load (the finished session stays), a jump to a turn while the drawing moves.
- Mutations: the transcript's error text edited by hand; the drawing not following a jump back; the session starting offscreen.
- Out of scope: `sections/write/` (phase 3 places it there), a real model, a composer the reader can type in.
- Done when: `rr page e2e/agent.spec.ts` and `rr t tests/agent-session.test.mjs tests/guides.test.mjs tests/docs.test.mjs` pass, and the typecheck is clean.

### Phase 3: the agent on the landing page

The owner's reason for Relay, 24 December 2026: it is agent first. An agent designs a system and a developer reviews it, and the diagram is how they understand each other. The section says so, and comes right after the comparison. Keep its heading, "Agents draw the system, you review it".

Runs inline, because it is one unit of work in one section.
Tag: site-quality-phase-3
Demo: scroll to "Write it yourself, or ask an agent": the agent plays, and the switch gives you the file.
Depends on: phase 2

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

- The section has a switch, "Ask an agent" and "Write it yourself". The agent is chosen first and plays when it is in view.
- "Write it yourself" is today's file and drawing: the three revision buttons, the editor, the error note and Copy file all stay. It opens on the finished file, ready to edit. The typing demonstration, its "Watch again" button and `session.ts` go, with the tests that were only about them.
- Without scripts there is no switch: the agent's finished session comes first, then the finished file and its drawing, as now.
- Under reduced motion the agent's session is finished and the switch works.
- Choosing the file pauses the agent, and coming back leaves it where it was. The section keeps the height of the choice on show, and nothing above it moves.
- React failing to load leaves the finished session. The editor failing to load its compiler says so, as now.
- Touches `src/sections/write/`, `e2e/write.spec.ts`, `e2e/failures.spec.ts` and `README.md` of the site.
- Mutations: the switch leaving both on show; the agent playing on out of sight; the file not editable after the switch.
- Done when: the full gate passes.

## Log

- Plan critique, opus: eight findings, all checked and applied. The guide demos became Astro components with their own published HTML, after a trial build showed the mechanism works. The transcript's test moved to the root, where the command is built. Phase 1 has four lanes instead of two, so that no lane holds two jobs. The color controls are the four roles whose change a reader can see and Relay can warn about.
- `hosts.spec.ts` counted the tab panels of the whole page, which the new section's panel broke. It counts its own section's now.

- Phase 1 review, opus: five findings, all applied. The test under the docs home's drawing could no longer fail after "Get started" moved above it, two statements on the privacy page were wrong, and the folded listing needed its script.
- The comparison's sequence listing stays open, against lane 1/b's brief: folded, it left about 300 px empty beside its drawing.
- On the owner's request the landing page's copy was rewritten plainly, and the hero's drawing stopped waiting for GSAP. It had shown nothing for seconds on a distant connection.
- `rr` let two runs share the host at once, and both wanted port 4390. Lanes run browser tests on a port of their own with `PORT_E2E`.
- The landing section with eleven kinds of diagram and the docs' Edit buttons were made before this plan, as samples the owner looked at. The final review covers them.
- The site's `Content-Security-Policy` stops Cloudflare adding its analytics. It would also have stopped the search's WebAssembly, so it allows that, and browser tests now run behind `wrangler dev` with the real headers.
- Final review, opus, over phases 2 and 3: nothing blocking and six findings, all applied. The main ones were color changes lost when the theme switched, and stories that played on while hidden.
- Done. The owner approved the merge and deploy on 24 December 2026.

## Follow-ups
