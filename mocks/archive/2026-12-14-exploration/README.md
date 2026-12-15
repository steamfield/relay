# Relay design pack (Plan 01 mocks)

Mockups for `Plans/01-design/01-claude-mocks.md`. Relay is a general system-design diagram tool: Mermaid flowchart syntax, a better-looking default, and optional animated state. rr and Foreman are two reference cases, not the product, and nothing in the design may depend on them. Two visual directions on identical content, then the recommended one worked through the reference scenarios, three unrelated architecture diagrams, the player, compact widths and motion.

Status on 14 December 2026: provisional. The pack draws in one visual language, Switchboard, chosen on board 11. The product owner has not signed off and the architect has not reviewed round 2. No reader or author has been tested.

## How to read this pack

Agents should start with the PNGs in `screenshots/`, then open the board HTML for the reasoning, then use `figure.html` to render any state that has no screenshot.

Every figure is generated in the browser from the unchanged scenario sources in `assets/scenes.js`. The board HTML therefore holds the prose and a `data-fig` JSON description of each figure, and the drawing itself only exists after scripts run. Open the boards from disk in a browser (`open mocks/index.html`); no server or build is needed.

## Read this first

The pack draws in one visual language, Switchboard. A part's surface states its role: a black plate routes traffic or holds a board of rows, a white plate does work, a drum keeps data, a hatched plate belongs to someone else. Waiting is the only filled colour.

There are two sources of frames. The working mock renderer (`assets/relay-mock.js`, every board except the comparison on board 11) lays diagrams out by rule and animates them. The hand-composed frames (`assets/comps.js`, board 11 and `screenshots/languages/`) set positions by hand to show the intended composition, and include the two rejected languages, Atlas and Blueprint. Where the two disagree, the composed Switchboard frame is the target and the renderer is the current state.

The earlier A against B direction board was removed. Its outcome is recorded in `REVIEW.md`.

A heavy line is the main path. An author marks it with Mermaid's thick link (`==>`). A plain graph with no thick links and no story gets its longest route automatically. In a story a heavy line means a held resource, so no automatic path is drawn there.

Three behaviours apply everywhere. A story figure is quiet by default: the diagram, one line with the play button and caption, and one disclosure holding the state summary, hop list, step index and transcript (`expanded=1` shows the full panel, used on boards 06 and 07). On a container narrower than 480 px a story opens on the parts its current step touches, plus whoever holds them, with a link to the full map (`near=0` turns this off). A part can hold its own diagram, opened from the picture or from a tree, to any depth (board 11, source form `%%@view root.child` from `Language.md`, self-contained in one Markdown file).

## Boards

| File | What it answers |
| --- | --- |
| `index.html` | Entry page with status and links |
| `01-baselines.html` | What stock Mermaid 12.4.1 and Beautiful Mermaid 1.1.3 do with the same graphs, what the rr and Foreman originals do, the one defect to beat, label inventory, the 360 px budget, cues the source cannot express |
| `design-system.html` | Tokens with measured contrast, type, spacing, every node kind, state, transfer and control, the layout rules, proposed changes to `DESIGN.md` |
| `03-rr.html` | Scenario A. Three transfers in flight, a finished task still holding its host, locks cleared before results, Agent 3 refused at m4-mini and accepted at m1-linux in one step, colour removed, long labels |
| `04-foreman.html` | Scenario B. Dispatch, question held, the two arrivals at 11600 and 12300 ms, comparison with the original, timing marked illustrative |
| `05-billing.html` | Plain graphs in light and dark, long labels, the decision, stored PDF beside a refused audit record, retry, failed against waiting |
| `06-player.html` | Two live figures, then each state: preview, playing, paused, step selected with focus, complete, reduced motion, no scripts and print, transcript closed and open |
| `07-compact.html` | Live 360 by 640 viewports at both ends of a tall figure, 320 / 360 / 720 / 1120 px, a narrow article inside a wide page, the originals at 360 px |
| `08-motion.html` | Cue and timing table, annotated keyframes: settlement pair, two-hop exchange, blocked transfer, simultaneous transfers |
| `09-system-design.html` | Generality. A web request path with a cache miss, an event fan-out with a failed consumer and a dead-letter queue, a two-zone health-check failover. A coverage table of typical system-design needs and where the mocks stand |
| `10-humans-and-agents.html` | The product goal: an agent explains a system to an engineer, and a non-technical person can read the same picture. One design decision followed end to end on a shop: plain-words walk-throughs of a payment succeeding and failing, the engineer's view of the same map, an agent's proposal with link-level changes and two decisions, the person's reply, the revised picture, a phone focus view, and the text outline an agent reads. All proposed, none in Language.md |
| `11-visual-languages.html` | Round 2, the current visual direction. One 23-part diagram in three visual languages (Switchboard recommended, Atlas, Blueprint), Foreman and rr in Switchboard under their originals, the quiet default embed, the phone focus view, and a diagram inside a part with a tree and zoom |
| `figure.html` | One figure in any state by URL parameter |
| `comp.html` | One hand-composed frame: `?d=platform|foreman|rr|orders|payclient|foremanPhone&skin=switchboard|atlas|blueprint` |

## Screenshots

`screenshots/` is generated by `tools/capture.mjs` and can be rebuilt at any time:

```bash
PLAYWRIGHT_ROOT="$(npm root -g)" node mocks/tools/capture.mjs
```

A substring argument limits the run, for example `node mocks/tools/capture.mjs viewport/`. The list of screens in that script is the screenshot index; file names say what they show.

| Folder | Contents | Naming |
| --- | --- | --- |
| `screenshots/boards/` | Each board, full page, 1304 px wide, 1x | `<board>.png` |
| `screenshots/languages/` | Round 2 frames composed by hand, cropped to the drawing, 2x. The current visual direction | `<diagram>-<language>-<width>.png` |
| `screenshots/figures/` | One figure cropped to its own box, 2x | `<scene>-<step or tNNNN>-<width>-<variant>.png`. Width is the container in CSS px, so `360` files are a 328 px figure in a 360 px page. `tNNNN` is a paused instant in ms. Variants: `light`, `dark`, `gray`, `directionB` |
| `screenshots/viewport/` | A real 360 by 640 (or 320 by 640) viewport, uncropped, 2x, figure at the top of the page. | `<scene>-<state>-<w>x<h>-top.png` |

The images to look at first: `figures/rr-busy-1120-light.png`, `figures/foreman-held-1120-light.png`, `viewport/rr-busy-360x640-top.png`, `viewport/foreman-held-360x640-top.png`, `figures/rr-t14800-refused-second-probe.png`, `figures/billing-t7100-stored-beside-refused.png`.

## Rendering any other state

`figure.html?scene=rr&step=busy&w=720` renders one figure. Parameters:

| Parameter | Values |
| --- | --- |
| `scene` | `checkoutPlain`, `checkout`, `rr`, `rrPlain`, `rrLong`, `foreman`, `foremanPlain`, `billing`, `billingPlain`, `billingFailed`, `billingLong`, `cache`, `cachePlain`, `platform`, `shop`, `shopPaid`, `shopDeclined`, `shopProposal`, `shopRevised`, `shopFocus`, `events`, `eventsPlain`, `failover`, `failoverPlain` |
| `treat` | `A` (default, cards and right-angle routes) or `B` (rows and curves) |
| `w` | Container width in CSS px. Omit to fill the page column |
| `step` | A step id for a settled still. rr: `split busy release results claim next arrive`. Foreman: `start assign held resume`. billing: `miss parallel error retry`. checkout: `submit waiting saved`. cache: `request miss fill hit`. events: `publish fanout refused dead`. failover: `steady drain recover` |
| `t` | Time in ms for a mid-flight frame |
| `mode` | `preview`, `playing`, `paused`, `selected`, `complete`, `reduced`, `noscript` |
| `theme`, `gray`, `chrome` | `theme=dark`, `gray=1` for the grayscale check, `chrome=0` for the drawing alone |
| `page` | `article` (680 px column with body copy), `phone` (16 px margins), `wide`, `bare`. `top=1` puts the figure at the top of the page |
| `plain`, `ids`, `key`, `proposal`, `facts`, `o` | `=1` each for the plain-words view, handle tags, reading key, change list and confirmed-or-assumed list. `o=TB` forces top-to-bottom. Used with `shop`, `shopPaid`, `shopDeclined`, `shopProposal`, `shopRevised`, `shopFocus` |
| `live`, `transcript`, `focus`, `scroll`, `sticky` | `live=1` for working controls, `transcript=open`, `focus=<step id>`, `scroll=stageEnd` or a pixel offset, `sticky=0` to unpin the compact control strip |

## The provisional decision

Look: Switchboard, from board 11. A part's surface states its role, the main path is the one heavy line, the ground is white, corners are square, and waiting is the only filled colour. It is recommended over Atlas and Blueprint because it carries animated state inside a part and still works in one ink.

Behaviour: the rules worked out on the mock renderer stand. Right-angle routes with one port per link, ownership as line weight with a lock and the holder's name, waiting as a filled face with the word and a glyph, a refusal that stays neutral until it arrives, five state words, a quiet default embed, and a focused neighbourhood on a phone.

No single-sided borders anywhere: no left bar, bottom rule, bracket, divider or progress track.

The product owner has not chosen a direction and the architect has not reviewed round 2. See `REVIEW.md` for every review and its outcome.

## What the renderer is

`assets/relay-mock.js` (parse, timeline, layout, SVG) and `assets/relay-figure.js` (caption, summary, hop list, controls, step index, transcript) are throwaway design tooling. They exist so that every screen comes from the same source and the same rules, with no hand-placed node. They are not a layout engine and Plan 02 should not port them. The layout rules they follow are written out in `design-system.html` under "Layout rules the mocks rely on" and marked `RULE:` in the code. No mock uses a coordinate, a per-scene style or a rule keyed to a node name.

Tokens are in `assets/relay.css`. The mocks add `--relay-hair`, `--relay-wait-tint` and `--relay-action-tint` to the set in `DESIGN.md`. The typeface is Seravek, a macOS system font used as a stand-in that cannot be redistributed; Atkinson Hyperlegible Next and Mono are the named candidate to bundle and have not been tried.

## Known limits of these mocks

The `events` scene fits at 360 px by folding the publisher and topic above the consumers. The `platform` scene (23 nodes) is the largest graph drawn. Its faults at 1120 px are listed on board 09, and at 360 px it is the only scene that still uses the scroll fallback, because seven stores share one rank.

Not handled at all: nested groups, links between peers in one rank, cycles, bidirectional arrows, graphs past about ten nodes, and author-defined state words. The coverage table on `09-system-design.html` lists these.

In the rr 360 by 640 first viewport the summary text is what names the holder and the waiting agents. The drawing shows two of three locks, and the control strip covers part of it.

The open findings from the review are in `REVIEW.md`. Read them before treating any screen as settled.

Timing in the Foreman story is illustrative and is labelled so on the figure. No mock shows a command stream, a percentage or a countdown.

## Questions the source format cannot answer yet

1. Which hosts an agent would try, and in what order. Edge order is declaration order only.
2. The text of the held question. There is no field for quoted message content.
3. Why a message is flagged for attention. The tone has no reason text.
4. That a message replies to an earlier one. Nothing links "Answer" to "Question".

## Pending

The Cinegram comparison has not been run, because its npm package downloads a platform binary on first use and that was left to the product owner. A draft source written from the documentation is at `baselines/foreman-held.dgm`. To run it: `npx cinegram@0.4.0 lint mocks/baselines/foreman-held.dgm`, then `npx cinegram@0.4.0 preview mocks/baselines/foreman-held.dgm -o mocks/baselines/foreman-held.cinegram.html`.

The formative comparison of still, manual steps and playback has no participants. The protocol and materials are in `study/README.md`.

The product owner's shortlist and choice of direction are open. `DESIGN.md` records the values here as provisional and a final direction is recorded only after Plan 02's checks.

The reference captures in `reference/` are of the deployed rr and Foreman sites, which were not diffed against the local checkouts (`~/Projects/rr` at 3e91603, `~/Projects/claude-codex` at 3a0f6ed).

## Other folders

`baselines/` holds the plain Mermaid sources (`.mmd`), the SVG output of both tools and PNGs at 1120, 680 and 360 px. `reference/` holds captures of the two originals. `study/` holds the comparison protocol. `REVIEW.md` is the review record.
