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

Two sections carry that argument, so they get the most space and the most work. **Open a part** is the one to remember. **Play a failure** is second.

## Sections

| Order | Section | What the reader does | What moves |
| --- | --- | --- | --- |
| 1 | **Hero.** Headline and lede left, live platform diagram right | Points at a part to light its links and neighbors. Picks a legend entry to find every part of that kind. Opens Orders without leaving the hero | Outlines draw, then each color plate slides 6 px out of register. The request then runs once down the main path |
| 2 | **Open a part** | Clicks into Orders, then Payment client. Returns by the path or the outline. Keyboard and touch work the same way | The existing camera: the map scales into the part and its interior resolves in place. A scripted pointer shows two levels once |
| 3 | **Play a failure** | Plays, pauses, scrubs and picks a step of the shop timeout. Switches the bank between “times out” and “approves” and watches the same system end differently | Messages travel, parts turn amber, the refusal stops at the bank. The step list follows |
| 4 | **Edit the file** | Types in a real Mermaid file beside its diagram, or uses one of three prepared edits: add a queue, make a link dotted, add a step | Parts that survive the edit slide to their new places. New ones print in |
| 5 | **Your agent can write it** | Plays, steps through or skips a session where an agent adds a failure story to an existing flowchart | `AgentDemo` from `@steamfield/ui` on the left. The diagram on the right changes after each file edit |
| 6 | **Where it runs** | Switches between README, static HTML, SVG and VS Code for the same file. Drags the frame from desktop to phone width | The frame resizes and the diagram takes its compact layout. Tabs use a sliding indicator |
| 7 | **Start** | Copies the install command, or pastes a flowchart and opens it in the playground | Copy confirmation only |

Section 2 comes before section 3 because opening a part needs no explanation. Section 3 then ends with a part the reader can open mid-story, which joins the two ideas: Payments is waiting, and inside it the charge sits in a retry queue.

Working headline: “Follow a request through your system.” Final copy goes through the writing pass, after the sections work.

## Motion

The signature is the press. A part's outline draws first, then its flat color lands slightly out of register. Use it for the hero entrance, for new parts in section 4, and at page scale for the sheet behind section 3. Use nothing else as decoration.

| Layer | Tool | Used for |
| --- | --- | --- |
| Inside a diagram | Relay's player and explorer | Messages, states, camera |
| Section entrances | `@steamfield/ui/reveal` with `revealGateScript` | One quiet entrance per section. Headings and body text never hide after they paint |
| Agent session | `@steamfield/ui/react/agent-demo` | Section 5 |
| Pointer demos, layout changes, frame resize | GSAP through the `withMotion` wrapper both sites use | Sections 1, 2, 4 and 6 |

Scripted demonstrations follow the rule both reference sites use:

- A demo plays once, when half of it is in view. It holds while it is offscreen or the tab is hidden.
- The reader's first pointer, key or touch input on it stops the script for good and leaves the controls live from that point.
- Pause and Replay are always visible. Only one demo runs at a time.
- Under reduced motion nothing starts, and each section shows its finished state with working controls.
- The server's HTML is a frame of the script at the live size, so starting it moves nothing on the page.

No section captures scrolling. The reader already has a timeline to scrub and a map to enter, and a third thing that takes over the wheel would compete with both.

## Build

Use Astro, React islands, Tailwind and GSAP at the versions both sites pin, in `apps/landing` with its own lockfile. Relay's packages gain no dependency. Diagrams compile at build time through the public API. The browser compiler is about 570 KB gzip, so load it only when the reader first focuses the editor in section 4. The three prepared edits are compiled at build time and need no compiler.

Copy the demo player from `openchart/site/src/demo`, as OpenChart did from OpenStudio, and record local differences. This is its third copy. Moving it into `@steamfield/ui` is the better home, but that changes another repository and needs its own decision.

Three things the library doesn't do today:

1. Highlight a part's links and neighbors on hover and focus, and every part of a kind from the legend. Build it in the page first, on the existing `data-node`, `data-route` and `data-legend` markup. Move it into the explorer if it proves useful there.
2. Move parts between two compiled layouts. Keep this in the page.
3. Let a scripted pointer drive the explorer. The explorer has no public call to open a path, so the script presses its real buttons. That also keeps the demonstration honest.

## Order of work

- [ ] **Slice 1.** Hero and “Open a part” at desktop and phone width, with final motion. Stop for the owner's review. These two decide whether the page works, and later sections copy their patterns.
- [ ] **Slice 2.** “Play a failure” and “Edit the file”.
- [ ] **Slice 3.** Agent session, hosts and start. Copy pass.
- [ ] **Slice 4.** Side-by-side motion review against both reference sites, recorded at the same widths. Fix what falls short.

## Acceptance

- At 1440 by 900, 1024 by 768 and 375 by 812, part of the hero diagram shows without scrolling.
- Every demonstration can be operated by pointer, touch and keyboard. A reader who touches nothing still sees each finished result.
- With scripts off, all seven sections show their diagrams and text.
- Layout shift stays under 0.02 through the whole page, including when demos start.
- The hero entrance and the camera hold 60 frames per second on a mid-range phone. Measure on a device.
- Light, dark and reduced motion each pass axe with no violations at desktop and phone width.
- Five people who haven't seen Relay use the page for a minute. At least four can say that parts open and that a diagram can play.

## Decisions for the owner

1. **Section 3's second ending.** The shop file has one ending. “Approves” needs a second story over the same graph. Recommended, because changing the outcome is what makes the demo worth touching.
2. **Name, logo and domain.** The page can be built without them. It can't go public without them.
