# Review record

Two reviews on 14 December 2026: the product owner's direction during the work, and an independent devil's-advocate pass over every board, the captures and the renderer code. No reader or author has reviewed anything.

## Product owner direction

| Direction | What changed |
| --- | --- |
| The goal is a general system-design visualization tool (Mermaid that looks good and supports animated state), not something shaped around rr or Foreman | Added three unrelated scenes (`cache`, `events`, `failover`) and the board `09-system-design.html` with a coverage table of typical needs. They exposed five rr-shaped assumptions in the layout, each now a general rule: groups as bands, duplicate names qualified by group, labels moved before they are dropped, stacking before breaking a word, and a scrollable fallback. Two role glyphs added (`gateway`, `external`). |
| Left borders are AI design slop. Remove them and use a different option for selected and active state | Waiting and failed cards lost the left bar: state is a filled face with a full outline at 1.5 px. The current step in the index is a filled row with a solid number disc. |
| Any single-sided border is slop, bottom borders included | Removed every one: direction B's row rules, spine and bracket, the figure's top and bottom rules, the divider above the hop list and transcript, the owner divider inside a card, the roster rules, the compact strip's top rule (now a fully enclosed bar), and in the board chrome the heading rules, nav rule, callout bar and table row rules (tables are now a full grid). |

## Devil's-advocate findings

Sound on review: every timing and state against `Scenarios.md` and `Language.md`, no fabricated data, no layout code keyed to a node or scene name, contrast computed from tokens, failed against waiting in grayscale, the set of player states, Foreman row alignment at 1120 px.

| # | Finding | Outcome |
| --- | --- | --- |
| 1 | A refused transfer read "Blocked" while still in flight | Fixed. In flight it is a neutral attempt. The stop bar, glyph, broken line and "Blocked" appear on arrival only. |
| 2 | Compact Foreman stacked at 328 px and folded at 288 px, against the stated rule | Fixed. An aligned pair now folds before it is stacked. Stability within a few px of width is still unproven and is a Plan 02 check. |
| 3 | The "cause and effect" frames did not have an endpoint off screen, and the strip clamped the caption | Partly fixed. The strip now names the moving transfer (sender, receiver, message, outcome) and wraps. The board prose is corrected. A frame with an endpoint off screen, and its reverse, is still owed. |
| 4 | The rr 360 by 640 caption claimed cues that the strip covers | Caption corrected. The strip still covers part of the drawing in the first viewport. Open. |
| 5 | In grayscale a refused line looked like a held line, and the Blocked glyph matched the Waiting pause bars | Fixed. Refused route is a broken line at resting weight, and Blocked has a slashed circle. |
| 6 | No side-by-side verdicts against the rr original, none at 360 or 720 px for either original, and cookie notices cover the reference captures | Open. |
| 7 | The compact rail merge has the same fault as the "defect to beat", and three gutter numbers disagreed | Numbers reconciled in the 07 caption. The rail merge is recorded as an open risk on 07 and in the README. Junction marks not drawn. |
| 8 | A and B differ only in routing and surface at 1120 px, and B was set up to lose | Resolved in round 2: the A against B board was removed and board 11 draws three languages that differ in composition. |
| 9 | Mismatched and mislabelled widths in the plain-graph comparisons, and no 1120 px comparison | Two tags corrected. Same-column comparison at 360 and 1120 px for every candidate is open. |
| 10 | Foreman's "Question held" inset is not beside its row, and the summary omits rows nodes and hides Running past four nodes | Open. |
| 11 | A rows node with state but no detail never shows its own state (billing queue) | Open. |
| 12 | Inset text does not wrap | Open. |
| 13 | A packet can sit under a callout on a short link, and departure ring and attention packet look alike | Open. |
| 14 | Compact strip clamped text and had an icon-only Replay | Fixed. |
| 15 | Compact role glyph drops per node, so peers disagree. A callout clips at the left edge at 320 px | Open. |
| 16 | Live figures advanced while the tab was hidden | Fixed by capping the frame step. No pause on scrolling out of view yet. |
| 17 | The print claim is unverified with a closed transcript | Open. Unverified. |
| 18 | The drawing jumped when the side panel grew | Fixed. The drawing is top-aligned. |
| 19 | "No capitals means mono" lets capitalisation pick the typeface | Open. Needs a testable rule. |
| 20 | Layout rules are not written as testable predicates, and the measurement tables are computed at load and not saved | Partly addressed: five more rules are on the design-system sheet. Thresholds and a JSON export are open. |
| 21 | Missing frames: billing `miss`, a backward jump, a second figure with the same ids, a long-label checkout, forced colours. One mislabelled tag | Tag fixed. Frames open. |

## Astra 6.3 design review

A second review, run on `gpt-6.3-astra` through foreman against the full screenshot set, with the brief that Relay is a general system-design tool. Its verdict: keep static-first with optional playback; direction A is the stronger start and is not approvable as final.

| # | Finding | Outcome |
|---|---|---|
| A1 | Blocker. Broken routes on ordinary diagrams: a route through the "Application tier" name, a refusal label across the route to the healthy zone, a stop bar on a zone name | Partly. Labels now avoid nodes and other routes, and a refusal into a group stops outside the group box, which fixes failover. In the cache figures at 360 px the route into API server 1 still passes behind the "Application tier" name (the name paints on top with a halo, so it is legible but still crossed), and the two cross-links below the servers still run close together. Routing does not yet reserve the title area. |
| A2 | Blocker. The progress track under the controls is a single-sided rule | Fixed. The track is removed. Progress is a ring round the current step number in the index and the phone strip. DESIGN.md updated. |
| A3 | Blocker. The scroll fallback for the event fan-out at 360 px shows one node | Fixed. A leading chain folds above and each consumer keeps its destination beside it. |
| A4 | Blocker. No example with cycles, 20 or more nodes, replication or nested groups | Partly. A 22-node `platform` scene with a retry cycle, shared stores, replication and outside systems is on board 09, with its faults listed. Nested groups, peer links in one rank and opposite-direction pairs are still not drawn. |
| A5 | Blocker. A refusal is disclosed before arrival in the hop list, strip and captions | Fixed in the hop list, phone strip and drawing: an in-flight refusal is neutral, reads "Attempt" and carries no label. Step captions are author text and still name the outcome. |
| A6 | The plain default lacks identity; plain rr uses 350 of 1120 px | Open. |
| A7 | Five state words fit jobs, not systems. The cache example is cache-aside | Open. |
| A8 | Role glyphs are weak; `gateway` and `external` are not in Language.md | Open. |
| A9 | The player overwhelms short diagrams and its primary control moves | Open. |
| A10 | The phone first screen repeats itself and can miss the subject | Open. |
| A11 | The grey base route shows under a refused line; a stub runs past the stop bar | Base route fixed: it is not drawn under a refusal. The stub past the bar is open. |
| A12 | Clipping at 320 px on Foreman, "Busy" lost on long billing at 360 px, cropped focus ring, part-empty final progress segment | The progress segment no longer exists. The rest is open. |
| A13 | "Next" hops at 55% opacity fail 4.5:1 | Fixed. Full-opacity secondary text at regular weight. |
| A14 | Draw a third direction built around topology | Open. This is the largest open item. |

## Product goal added after the Astra review

The product owner then stated the goal the pack is judged by: Relay serves system-design engineers and agents, an agent should be able to design a system and explain it to an engineer with Relay, and the top test is that a non-technical person can look at the diagram and make sense of it. `10-humans-and-agents.html` proposes five features for this (plain words per part, a reading key, shared handles, proposed changes, questions for the reader) and the text outline an agent reads. None is tested with a reader, and none is in Language.md. The proposal frame does not fit at 360 px and uses the scroll fallback.

## Astra 6.3 second review, against the product goal

Astra reviewed the pack again with the goal quoted to it. Verdict: still short of the goal. A non-technical reader could name the parts of the shop and could not say what happens to their order.

| # | Finding | Outcome |
|---|---|---|
| B1 | Blocker. The proposal drew a different system from the one its change list described; no success or failure branch; a removed part kept a live link | Fixed. The shop has an explicit "Payment accepted?" decision with labelled Yes and No links. Links can be marked new or removed, and the proposal shows both failure branches. |
| B2 | Blocker. The agent outline lost subtitles, reasons, limits and answers, and its panels were blank | Fixed. The outline carries both names, the technical line, link verbs, changes with reasons, decisions with options or answers, and statements. The panels render. |
| B3 | Blocker. The key claimed timing meanings for line styles that Language.md does not give | Fixed. The key says nothing about waiting and lists only marks in use, including Changed and a decision tag. |
| B4 | Plain words explained nouns, not the story | Addressed. Plain names are the primary label, links carry verbs, and two walk-throughs trace one purchase to an outcome line. Untested with a reader. |
| B5 | Questions ambiguous, replies fragile | Addressed. Decisions have stable ids (D1, D2), options with consequences, and an answered state that persists into the revision. |
| B6 | The phone proposal hid what was under review | Partly. A hand-authored focus view shows the changed path with its decisions. The full map and the walk-through still use the scroll fallback at 360 px. |
| B7 | Large graph: replication route nearly coincides with an event route; retry label far from its origin | Open. |
| B8 | Switching audiences moved every part | Fixed for the shop: all views share one top-to-bottom layout. Handles are off in the drawings. |
| B9 | Key omitted Changed; packet covers a label when paused; failover stop bar sits under "Blocked" | Key fixed. The other two are open. |
| A1 | Cache at 360 px still routes behind the group name | Open. |
| A3 | Event fan-out at 360 px: refusal mark cuts into the Inventory card | Open. |
| A5 | "Attempt" appeared only on sends that will fail | Fixed. Every send in flight reads "In flight". Author captions still name outcomes. |
| A12 | Ring part-filled at completion; stale "rule above and below" text; 22 nodes | Fixed: the ring is full in complete mode, the text is corrected, the count is 23. Foreman 320 px clipping and the long billing label are open. |

Not drawn from Astra's list of opportunities: asking about a selected link, and checking a stated promise against the paths.

## What this means for the handoff

Items 6, 8 and 9 mean the comparison work in Plan 01 is not complete. Items 10 to 13, 15, 17 and 19 to 21 are defects or gaps in the mocks that Plan 02 should read as open questions, not as settled design.


## Product architect review, round 2 (14 December 2026)

The architect preferred the product direction to the visual direction and asked for three things. Outcomes:

| Point | Outcome |
| --- | --- |
| Visual design is generic; the original Foreman has more hierarchy and personality | Addressed in frames, not in the renderer. Board 11 draws one 23-part diagram in three languages (Switchboard, Atlas, Blueprint) that differ in part anatomy, type, what carries meaning and composition. Switchboard is recommended. Foreman and rr are drawn in it under their originals. |
| The player competes with the diagram | Fixed in the renderer. A story is quiet by default: diagram, one line with play and the caption, one disclosure for the rest. Checkout at 680 px went from about 500 px tall to about 190. |
| Plain unanimated diagrams must be compelling | Addressed in frames only: the platform map in Switchboard. The renderer's plain default is unchanged. |
| Mobile needs a different composition | Fixed in the renderer. Under 480 px a story opens on the parts its current step touches, with a link to the full map. Foreman's held question shows three of five parts. A Switchboard phone frame is composed by hand. |
| Three distinct visual languages | Done on the platform diagram. Atlas and Blueprint are not drawn for Foreman or rr. |
| Beat rr and Foreman on craft | Still frames only. Motion is not compared. |

The earlier A against B direction board was removed in this round: B differed from A only in borders and connectors, which is the fault the architect named. Direction A's behaviour rules stand.

## Product owner direction after the architect review

A part should be able to hold its own diagram, reached through something like a tree view, so a big-picture design can also carry the internals of its parts. Drawn on board 11: a stacked plate that says how many parts are inside, a tree beside the picture, a path line, a zoom on open, and the outer neighbours kept as dashed parts. Not drawn: a story that crosses levels, a third level, the phone layout.

The owner also said the designs felt like AI slop and that the condensed typeface looked bad. Changes made after auditing against the slop checklist: the off-white ground became white, tinted rounded group panels became a hairline outline with the name set on its top edge, plates lost their rounded corners and pills, the monospaced face was removed from subtitles and kept only for names that are identifiers, the "worker" subtitles that repeated their group name were deleted, the tracked uppercase band names in Blueprint became sentence case, the player strip lost its enclosing card and number disc, bold lead-in labels were removed from board captions, and the condensed face was replaced by the regular-width face the rest of the pack uses. Kept on purpose: the hatch on outside systems and the glyph beside each state word, because each tells two things apart without colour.

Not reviewed again by Astra or the architect after these changes.

### Gaps closed before the architect's second look

| Expected objection | What was done |
| --- | --- |
| Switchboard exists only as hand-composed frames | Applied to the working renderer in light and dark, so every board draws in it and the Foreman and rr scenes play live in it on board 11. The black lock strip and store-under-owner placement are not in the renderer. |
| The three-language comparison rests on one static diagram | Atlas and Blueprint are also drawn on Foreman's held question. Atlas loses the dispatch board; Blueprint keeps it but every part is the same outlined cell. |
| "Beats the originals" is shown only in still frames | The live renderer scenes sit under the stills. Motion is still unjudged. |
| Drill-down is one example, two levels, desktop only | A third level (inside the Payment client) and a phone layout are drawn. |
| No reader has seen it | Still true. Nothing in this pack can close that. |

## Product architect, second review (14 December 2026)

Verdict: commit to Switchboard, stop exploring directions, promote nested diagrams to a core capability, and start technical feasibility work. Four points to push on.

| Point | Outcome |
| --- | --- |
| 1. Gap between the composed platform map and the renderer's | Narrowed, not closed. The renderer now draws a heavy main path (Mermaid's thick link, or the longest route when a plain graph has none), a dot at each link's source, and places a part nothing points at beside what it feeds. Board 11 shows both maps with a table of which composition rules are automatic and what each remaining one needs. Crossing reduction and trunk routing are not in the mock. A store-under-owner rule was tried and backed out because it broke names in a nine-part row. |
| 2. Plain diagrams are not a clear step past Beautiful Mermaid | Improved. Unannotated graphs get the automatic main path and source dots. Board 11 puts checkout and billing beside Beautiful Mermaid. The gain on a three-part chain is still modest and the board says so. |
| 3. Nested phone view scrolls a desktop interior | Fixed for both interiors: recomposed in two columns at 360 px with no sideways scroll. Composed by hand. The 23-part top level still scrolls. |
| 4. Nested source format | Aligned with the spec. Board 11 now uses `%%@view root.child`, self-contained in one Markdown file, and drops `%%@inside` with a file path as the first form. |

Still unverified, as the architect noted: transition smoothness and reader comprehension.
