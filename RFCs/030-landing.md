# RFC 030 · Landing page

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Draft for the owner's review

| Scheduling | Agreement |
| --- | --- |
| Requires | [019](019-explorer.md), [020](020-reader.md), the offset print style in [DESIGN.md](../DESIGN.md#offset-print) |
| Can run alongside | [025](025-assurance.md), [026](026-pilot.md) |
| Blocked from going public by | [027](027-release.md), because the install command needs a published package |
| Owns | `apps/landing` |

One page that lets an engineer judge Relay in a minute by using it. Every demonstration on the page is Relay itself, running on a file the reader can see. No videos and no drawings of the product.

The bar is the OpenChart and OpenStudio landing pages. Match their motion, their hand-off from demonstration to reader, and their behavior without scripts. Exceed them on how much of the page the reader can operate.

## What the page has to say

A diagram in a README shows the parts of a system. It doesn't show what happens when the card times out, and it either hides the inside of each service or draws everything at once. Relay adds both to the Mermaid file the reader already has: steps you can play, and parts you can open.

The strongest moment is the two together. A payment times out, the diagram opens Payments, the charge is sitting in a retry queue, and coming back out lands on the exact moment you left. The explorer already keeps that place. The page is built around it.

First-screen copy, to be tested before slice 1 is approved:

> **Open the parts of a system. Play what happens between them.**
>
> Relay turns the Mermaid flowcharts in your Markdown into diagrams you can play and open. Everywhere else, the file still reads as Mermaid.

## The example

One small checkout system carries the hero, the main demonstration and the editing section. Write it for this page. Neither existing example fits: Platform is 963 by 1,186 px, needs 682 px on a phone and has no steps to play. Shop has the right story, but it is a 1,044 by 136 px strip that turns into a 193 px column in a hero-sized space.

The new example needs a readable layout in an 880 px column and in a 288 px phone slot, one authored story (charge, timeout, wait, retry, paid), and Payments with a retry queue inside it. Check both layouts before building anything around it. Platform appears once, later, to show scale. The two must not share part names that mean different things.

## Sections

| Order | Section | What plays by itself | What the reader can do |
| --- | --- | --- | --- |
| 1 | **Hero.** Copy left, checkout diagram right, with links to the playground and docs | The diagram prints in. The charge times out, the order waits, the retry goes through and the order closes | Pause, scrub, pick a step, or open Payments |
| 2 | **Where did the charge go?** The main demonstration, at full width | The story reaches the timeout. The diagram opens Payments and shows the charge waiting in the retry queue. It comes back to the same moment and the order closes | Everything in the hero, plus the path, Back and the outline. Any part with something inside opens at once |
| 3 | **The same on a big system** | Platform prints in, then settles. No tour | Open Orders, then Payment client. Pointing at a part lights its links |
| 4 | **Write it, or have your agent write it** | An agent adds the failure story to the checkout file, and the diagram changes after each edit | Step through the session, type in the same file, or apply a prepared edit. Copy the finished file |
| 5 | **Where it runs** | Nothing | Switch between GitHub, a docs site, an exported SVG and VS Code for one file. Each says what it keeps: playback and opening, a still, or plain Mermaid |
| 6 | **Start** | Nothing | Open the playground, read the docs, or copy the install command once the package is published |

## Motion

The signature is the press. A part's outline draws first, then its flat color lands slightly out of register. Use it for the hero entrance, for Platform in section 3 and for new parts in section 4.

| Layer | Tool | Used for |
| --- | --- | --- |
| Inside a diagram | Relay's player and explorer, at their existing speeds | Messages, states, camera |
| Section entrances | `@steamfield/ui/reveal` with `revealGateScript` | One quiet entrance per section. Headings and body text never hide after they paint |
| Agent session | `@steamfield/ui/react/agent-demo` | Section 4 |
| Print-in and layout changes | GSAP through the `withMotion` wrapper both sites use | Sections 1, 3 and 4 |

| Demo | Starts from | Beats | Ends on |
| --- | --- | --- | --- |
| Hero | Finished drawing, before the first step | Print in, about 1 s. Story, about 10 s, with the waiting state held long enough to read | Order paid |
| Where did the charge go? | The step before the timeout | Timeout, 1.5 s to read. Open Payments, 2.5 s to read the queue. Return, retry, paid. About 14 s in all | Order paid, at the top level |
| Big system | Finished drawing | Print in by rank, about 1.2 s | Finished drawing |
| Agent session | Plain flowchart beside an empty session | One diagram change for each file edit | Finished file and its diagram |

These times are starting points. Tune them by eye in slice 1.

### Who is in control

- A demo never waits for the reader to choose something. It plays once by itself, start to finish, when half of it is in view and its section entrance is over. It holds while it is offscreen or the tab is hidden.
- The reader's first press or key on a demo stops the script and does what they pressed, from where the script was. Starting a touch scroll doesn't count.
- One demo runs at a time. When two are in view, the one with more of it on screen plays and the other holds.
- A demo never moves keyboard focus and never scrolls the page.
- Reserve the tallest view's height before a demo starts, so opening a part moves nothing below it.
- Pause and Replay stay visible while motion is allowed. Under reduced motion nothing starts, each section shows its finished state, and Relay's step buttons and openable parts still work.

No section captures scrolling.

## Build

Use Astro, React islands, Tailwind and GSAP at the versions both sites pin, in `apps/landing` with its own lockfile. Relay's packages gain no dependency. Diagrams compile at build time through the public API. The browser compiler is about 570 KB gzip, so load it only when the reader first focuses the editor in section 4. Prepared edits are compiled at build time and need no compiler.

Copy the demo player from `openchart/site/src/demo`, as OpenChart did from OpenStudio, and record local differences. This is its third copy. Moving it into `@steamfield/ui` is the better home, but that changes another repository and needs its own decision.

Work outside `apps/landing`:

1. **Explorer.** Add a public call that opens a path without moving focus or scrolling. Today every navigation focuses its destination and can scroll it into view, which is right for a reader and wrong for a demo that plays by itself.
2. **Player and explorer controls.** Replace the single-sided borders with spacing or full outlines. They break [DESIGN.md](../DESIGN.md#switchboard-handoff) and will be on show in every demo.
3. **Playground.** Check whether a draft can be handed over from another page. If not, section 6 links to an empty playground and has no paste box.

Highlighting a part's links in section 3 and moving parts between two layouts in section 4 stay in the page. An interactive legend is out until testing shows readers need it.

## Order of work

- [ ] **Slice 1.** The checkout example, then the hero and “Where did the charge go?” at desktop and phone width with final motion. Includes the explorer call and the borders. Stop for the owner's review.
- [ ] **Slice 2.** Big system, and the writing section.
- [ ] **Slice 3.** Hosts and start. Copy pass.
- [ ] **Slice 4.** Side-by-side motion review against both reference sites, recorded at the same widths. Fix what falls short.

## Acceptance

- At 1440 by 900 and 1024 by 768, the whole hero diagram shows without scrolling. At 375 by 812 and 360 by 640, the first screen has the headline, one action and a readable part of the diagram.
- No diagram text renders below 12 px, including in a 288 px slot. Checkout never needs sideways scrolling.
- A reader who touches nothing sees every demo reach its result. Every demo can also be operated by pointer, touch and keyboard.
- Tests cover a fast scroll past a demo, a press while the camera is moving, a background tab, Replay, and turning on reduced motion partway. In none of them does a demo take focus or scroll the page.
- With scripts off, every section shows its diagram and text.
- Layout shift stays under 0.02 through the whole page, including when demos start and parts open.
- The hero entrance and the camera hold 60 frames per second on a mid-range phone. Measure on a device.
- Light, dark and reduced motion each pass axe with no violations at desktop and phone width.
- Five people who haven't seen Relay try the page, at least two of them non-technical and two on a phone. At least four can do each of these without help: say what Relay adds to a Mermaid flowchart after the first screen, say where the failed charge waited and what closed the order, open Payments and get back, and find where to try their own diagram. Keep them out of the [release pilot](026-pilot.md).

## Decisions

- **One story, playing by itself.** The owner ruled out a choice of outcomes on 22 December 2026, because a demo that waits for a choice looks paused. A product review suggested holding on the timeout until the reader opens Payments. The same rule applies, so the demo opens Payments itself.
- **Still open: name, logo and domain.** The page can be built without them. It can't go public without them.
