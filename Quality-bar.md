# Design and UX release criteria

**A diagram has to hold its own on the rr or Foreman landing page.** Both originals are the floor. Stock Mermaid is the baseline we intend to improve on substantially. These tests judge the default renderer. They apply at design review, at the first implementation of each behavior and again before release.

The proposed thresholds below make “significantly better” a product decision. They measure a visible preference and a practical improvement in use. A small pilot cannot establish statistical significance. No scores have been collected.

## Compare the right things

| Review | Matched content | How to compare |
| --- | --- | --- |
| Plain graph | Checkout from [Product](Product.md), rr with its annotations removed and the billing graph from [Scenarios](Scenarios.md) without annotations | Render the same graph with stock Mermaid, Beautiful Mermaid and Relay defaults. Use the same available width, theme, page typography around the figure and label content. No manual positioning or overrides. |
| Ownership | [rr “How it works”](https://rr.steamfield.io/) at contention, release and first retry versus scenario A | Compare the published experience or the pinned local source version with Relay on the same page width. Judge the ownership relationship, waiting location and movement on release. |
| Supervision | [Foreman's landing diagram](https://foreman.steamfield.io/) when a question is held, answered and delivered versus scenario B | Compare row-to-worker correspondence, continuing work, question direction, time to inspect and return to playback. |
| Interactive use | Scenarios A and B in Relay and Cinegram alongside the closest supported stock [Mermaid ordered-edge animation](https://mermaid.js.org/syntax/flowchart.html) | Supply the same facts in accompanying text, match time available and avoid adding custom JS to the baseline. Record any feature that cannot be expressed. Compare locating an event, reading the outcome and recovering a missed step. |

Use the revisions in [Problem-statement.md](Problem-statement.md) if the sites change. Record browser, font, container width, renderer version, settings and the exact source alongside each review. Match the reference theme for direct comparison. Also review Relay in both themes. The canonical excerpts shorten the original stories. Compare who owns the resource or is waiting, and how easily the change can be traced. Use the timing notes in [Scenarios](Scenarios.md) for rr's reading pause and Foreman's delivery-based illustration. Do not score the original Foreman page against Relay's resume instant. Compare equivalent events, then stress the longest labels and original peer counts. Do not claim equivalence for omitted recording or simulation features.

## Reference floor

At 1120 and 360 CSS px independently, have a designer and an engineer review each reference beside the candidate. Use the [328 px article slot](https://github.com/steamfield/relay/blob/research-archive/evidence/phone/README.md) at 360 px and record the actual drawing width and smallest rendered text after transforms. Verify the 288 px slot at 320 px for overflow. Add 720 px to catch awkward transitions. For each applicable row, record **below**, **meets** or **exceeds**, with the specific element and evidence. A “below” blocks release. Resolve disagreements by rerunning the reader task or revising the design. Never average away a weak mobile result.

| Dimension | A result below the floor | What to demonstrate |
| --- | --- | --- |
| Composition | Equal boxes float in excess whitespace or unrelated edges run through labels. | A clear starting point, coherent groups, aligned peers, deliberate negative space and routes a reader can follow across the entire figure. |
| Type and finish | Tiny machine names, crowded glyphs, inconsistent baselines, clipped status strings or faint key labels. | Readable hierarchy at page size, optical alignment, intentional terminals, consistent icon weight and legible changing values. |
| Information | A generic active color hides who owns a lock or where a question is pending. | Name the holder and waiting callers on rr. Identify the exact held row and two active peers in Foreman before pressing Play. |
| Motion | Direction is ambiguous, a pulse competes with the main event, or the destination changes before arrival. | The eye can follow departure, transit, arrival and lasting consequence. Simultaneous work reads together. A pause at any point is coherent. |
| Reader control | Seeking loses context, labels shift controls or the reader waits for a loop to see an event again. | A reader can revisit the outcome, resume, pause mid-flight and replay without losing their place. Verify Pause stays reachable while looking at the last worker on a phone. |
| Compact composition | The phone receives a scaled-down desktop canvas or a stack with disconnected labels. | Relationships stay traceable and type remains legible. Check narrow embeds and the first 360 by 640 px viewport with real page margins. At rr’s motionless poster, identify the holder, waiting callers and location without scrolling. |
| Still and accessible use | The first frame is empty or understanding depends on playing or distinguishing hues. | The chosen still, direction marks, transcript and keyboard controls communicate the same events under reduced motion, print and no scripts where applicable. |

The intended improvements over the originals are inspectable step outcomes even with reduced motion, more legible narrow labels and a consistent pause at the end of the chosen step. Preserve what already works in each original. No credit for matching their exact colors.

## Evidence before committing to the renderer

Before the first formative story session, verify [all 18 presentation cases](https://github.com/steamfield/relay/blob/research-archive/experiments/008/protocol.md#validate-the-study-before-inviting-readers). Use the [matched Foreman timeline](https://github.com/steamfield/relay/blob/research-archive/evidence/008/README.md#matched-comparison-and-current-recommendation) and plain comparisons in [02](Plans/02-static/02-feasibility.md). The earlier drafts change the timing. Regenerate unseen recovery variants for the pilot and verify event times, available width and visible states before exposing participants. Record setup, source length, per-page adjustments, waiting-state visibility and phone behavior. If a tool already clears the bar, document what Relay still needs to add and test reuse first.

Try a poster with prose, manual step selection and timed playback on the three different stories. Rotate the pairings across at least three formative sessions so nobody answers a familiar story twice. Use the [scenario questions](Scenarios.md), record wrong answers, missed events and time to recover, and check the phone at 360 by 640 px. This is a way to find failures, not a preference poll. If people lose the source or destination, revise the route or caption and repeat. If timed motion adds confusion, prioritize manual inspection and revise the timing before building playback.

During [02](Plans/02-static/02-feasibility.md) test source edits on paper alongside automatic layout. The designer, product owner and colleagues may do these early exercises. Reserve fresh readers and authors for the release pilot.

## Release pilot

Use the [frozen candidate](RFCs/024-candidate.md) and collect the formal results in [026](RFCs/026-pilot.md). Use two groups of five for R1 through R5. Reserve a separate group of five for R6. Before seeing Relay’s player or guide, the five authors perform R1. Start R5 at the first plain paste without revealing a solved story. These authors then perform [R2](Product.md), then one tries a new fan-out story and another tries the clean installation in R4. A person who saw an exercise’s solution during formative work cannot count toward that exercise. Record results per story, width and method. Do not generalize a small pilot to market demand.

1. **Comprehension (R3, readers only).** Show each reader rr and Foreman in Relay once, alternating which comes first and which is on the phone. Ask both questions per story. Four of five must answer both correctly on each story within 45 seconds. Keep the first attempt separate from recovery tasks.
2. **Visual preference (R1, authors only, before R2).** Present the plain checkout, rr and billing graphs at 360 and 1120 px. Randomize unbranded stock Mermaid, Beautiful Mermaid and Relay. Ask authors to rank all three by willingness to publish unchanged and explain why. Allow ties. For each ballot derive separate Relay versus stock and Relay versus Beautiful Mermaid votes. A tie earns no win. At least four of five must prefer Relay over stock Mermaid for each graph at each width. At least three of five must choose Relay over Beautiful Mermaid in each pairing. Count ties separately. A repeated legibility complaint requires a fix.
3. **Recovery (readers after R3).** Prepare three unseen variants per story with different recipients and outcomes of comparable difficulty. Rotate the variant-to-tool assignment across readers. Nobody should know the tested answer from R3 or a prior trial. Use a separate practice story. Start just after an event. Ask readers to find it again, identify the participants and report the outcome. Compare Relay with ordered Mermaid and Cinegram on equivalent content. Give everyone the same facts and a practice turn on each tool. Rotate order, switch the target event between attempts and record familiarity. Score the answer, not the presence of a button. Set a 45-second timeout, counted as a failure and 45 seconds. Four of five must succeed in Relay on each story without waiting a whole cycle. Require at least 25% lower median time than stock Mermaid and no fewer correct answers than either alternative. Against Cinegram, require a median within 10% of its time or better. If the tools cannot show equivalent content, record the gap and use equivalent accompanying prose. Exclude familiar or unmatched trials from the speed gate and rerun with fresh matched tasks. Report excluded results separately.

Also place a generated figure into a local copy of one real reference page at its actual content width. Preserve host navigation, nearby copy, fonts and theme. Compare the original and replacement on a phone and a desktop. Require the reference floor in context without extra component code or copy-specific styles. Keep the original projects and deployed sites untouched.

## R5 · One explanation across hosts

Start the stopwatch at paste on the first Playground exercise after R1. Use an unannotated graph and a clean default that reveals no solution to R2. Record time to a correct diagram before helping. Four of five authors must succeed within 30 seconds. Reuse an R2 author to complete the [portability walkthrough](Apps.md) with the packaged VSIX and web build. Require an unchanged round trip through reader, editor and site for every marked block of the [mixed document](Examples/relay-walkthrough.md). Verify working SVG, ordered outcomes, keyboard access, correct failure location, host-appropriate fallback and no stale export. Record actual pane width. A full-width preview cannot stand in for a split editor.

## R6 · Keep your place while exploring

In [06d](Plans/03-motion/06d-nested-diagrams.md), use the [shop task and scoring](specs/2026-12-14-nested-diagrams.md). Require four of five fresh readers to find the queue, retry worker, one-minute delay and order-closing event and return to their original point within 90 seconds unaided. Record device and first action. Independently verify keyboard, reduced motion, sibling jumps, exact 350 ms restoration and no hidden work. A lost frame or inaccessible destination blocks release.

Use the [platform](Examples/platform.md) for the separate visual review. Check 23 root parts and internal counts of six and four. Confirm direct outside connections, compact interiors without horizontal scrolling at 360 px, outline access at the dense root, and agreement across print, web and the editor. Compare the same source with the composed references. Record route crossings, label collisions, clipped terminals and remaining layout interventions. Never substitute a hand-composed capture for generated output.

## Evidence to retain

For each miss, record the reviewer observation, failing state, width and original comparison. Assign the fix to a design token, reusable component, layout rule, timing rule or control behavior. Recheck both reference stories and the billing case after the change. A special case keyed to a demo name, node ID or hard-coded coordinate cannot satisfy this gate.
