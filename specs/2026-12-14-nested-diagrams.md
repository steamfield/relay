# Explore a system one level at a time

**Required in v1 · 14 December 2026** · [Try the source on paper](../Examples/shop.md) · [Execution plan](../Plans/03-motion/06d-nested-diagrams.md)

A teammate asks why an order is still open. At the shop level, the answer is that Payments is waiting. The engineer on call needs to know which queue holds the charge and who retries it. Putting every queue on the overview makes the first question harder. Sending the engineer to a separate diagram loses the point in the explanation that prompted the question.

**Hypothesis.** Readers can follow one system from overview to implementation if the thing they select becomes the subject of the next diagram, and they can always get back to the same moment. Test that with both audiences during feasibility and again on the release candidate.

## The reader experience

1. **Start in Shop.** Checkout, Orders, Payments and the card provider fit comfortably in an article. Only Orders and Payments have interiors. A small, consistent cue makes this visible before hover. Each whole target is operable by click, tap, Enter or Space. A named group can also have an interior via its header. Its contents retain their own hit targets.
2. **Open Payments.** The selected shape expands briefly into the same figure space. Its name stays visible as the heading as the internal map resolves. The reader sees how Charge API handles a timeout. Keep familiar boundaries such as Orders and the card provider where the author included them. Give the internal diagram its own readable layout. Avoid magnifying the overview or laying out the entire system again.
3. **Open Retries.** The path now reads “Shop › Payments › Retries”. The reader can see Pending charges, the retry worker and the one-minute policy. Opening the worker would imply there is another level, so it has no disclosure cue. The one minute is a system fact, independent of the time it takes to play the example.
4. **Compare Orders.** A compact **Explore system** control opens a hierarchical outline of the authored views. Mark the current view, expand its ancestors and allow a direct jump to Orders. Expanding an outline branch only reveals its children. Selecting its name navigates. Keep the outline closed by default in article embeds. In a wide workbench, test a persistent outline beside the same figure.
5. **Return.** Back retraces visits, including sibling jumps. The path goes directly to an ancestor. After jumping from Retries to Orders, Back returns to Retries, while choosing Shop returns to the overview. Preserve the previously selected step, layout at the current width and focus on the originating control. New documents open at the root.

### Visit history

Apply [these transitions](https://github.com/steamfield/relay/blob/research-archive/evidence/007/data/transition-table.md) within one figure. Name Back for its target, such as “Back to Retries”. Selecting an ancestor in either the path or outline removes visits through its latest entry. If the outline skipped that level on the way in, replace the current view without pushing another visit. Back from the overview cannot return to a child.

A jump during an entrance discards the unvisited destination. If someone already followed a plate inside the entering view, that view counts as visited. Announce only the final location. Back restores focus to the originating plate, the outline destination or Explore system if the sheet has closed. Fall back to the heading if the control no longer exists.

### What makes the zoom feel graceful

- Zoom the whole map toward the chosen node or group. Its neighbors, routes and labels move together. Fade its label before revealing the interior at that same point. Reverse the motion into the restored parent on Back or a one-level breadcrumb. Keep the controls and breadcrumb at normal scale. The preview uses 540 ms in and 470 ms out. For sibling jumps, skipped levels and offscreen anchors use a 150 ms fade with a clear path. Never imply that unrelated nodes transform into each other. Rapid navigation must settle on the last chosen view.
- At 360 × 640, keep Back, the current name and the start of the new diagram visible together. Fold longer paths into the outline. Let the outline temporarily replace the drawing or open as a dismissible sheet. Restore focus on dismissal. Never stack a permanent tree, transcript and player above the map.
- With reduced motion, switch instantly. Announce the new path once and focus the new heading on entry from the diagram or sheet. In the persistent editor outline, test keeping focus on the chosen entry against the heading default. Adopt that exception only after keyboard and screen-reader trials. Use nested lists with disclosure buttons and separate destination controls, standard keyboard order and a current-location cue. A visible focus indicator and the names “Explore Payments” and “Back to Shop” must suffice without color, motion or a mouse.
- A plain leaf diagram keeps its original appearance. Navigation requires no timeline. Each level must pass the [same visual review](../Quality-bar.md) on its own, including a static map with the outline closed.

## Two complementary fixtures

The [platform](../Examples/platform.md) follows the [Switchboard compositions](https://github.com/steamfield/relay/blob/research-archive/mocks/11-visual-languages.html#inside). Open Orders, then Payment client. Trace the external Payments connection at both levels. Resolve [outside neighbors](../Language.md#view-declarations) once from the document. Render them as dashed context and generate the child counts and outline from the same model. Fit both interiors without sideways scrolling at 360 px. Keep the outline reachable at the dense root.

The [shop](../Examples/shop.md) deliberately takes another path through Payments and Retries. Use it for sibling navigation, resuming playback and R6. These are separate documents. Never combine roots by name.

## What happens to time

Each level answers its own question and can have its own story. Opening a child freezes the parent at the exact frame, even halfway along a link. The child opens on its own poster or plain graph. A previously visited view restores its last frame. Only the visible view can play, and returning never resumes it automatically. Continue is explicit. Playback never opens an interior on its own.

**Critical test.** Leave Shop at 350 ms into the first transfer. Inspect the static Payments interior. Play the retry example to completion. Return to Shop. The original transfer is still halfway through and can finish once. No state from the example inside Retries has changed Shop. Separately test entry from the pending poster, where returning should still offer Play from start.

**When motion preferences change**, settle every paused or playing view, including hidden parents. Preserve a manually chosen result, an unstarted poster and a completed story. In the [Shop regression](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest), a parent at 350 ms now shows step one settled at 700 ms. Its reading pause lasts until the next departure at 3200 ms. Restoring full motion must keep that outcome until Continue.

This keeps the explanation honest. A future author might want the *same request* to travel across levels. That needs explicit correspondence between events. Matching labels or elapsed milliseconds cannot establish it.

## Authoring and fallback

Each diagram is a complete Mermaid block. Add one [view declaration](../Language.md#view-declarations) per block. A path names the parent component by stable ID. Its displayed label supplies the child title and outline entry. No second hand-maintained tree. The [shop example](../Examples/shop.md) uses four blocks, three levels, two sibling branches and a mix of plain and animated views.

Only authors who connect blocks get the navigator. Keep unrelated prose and diagrams in place. Print and no-script reading expose the individual titled maps in source order with their text equivalents. A compatible Mermaid-only host can show the four graphs separately. A selected SVG represents one explicitly named view and settled outcome. Copying the whole example as Markdown preserves the exploration.

## Decision test

Give five new readers the shop overview, including people who do not work on the implementation. Ask “Where is the charge waiting, what tries again, and after how long?” Then ask them to find what closes the order and return to the original point. Do not name the navigation controls. Alternate phone and article widths. Record the first click, wrong turns, whether the reader lost their place and whether they assumed the inner story advanced the outer one.

Use a single 90-second timer for both questions and the return. Require visits to Retries and Orders, identification of Close order after Paid, and restoration of the original Shop poster. A guess from the overview alone cannot pass. The R6 threshold is four of five completing the journey unaided with all facts correct. Repeat the complete journey by keyboard and with reduced motion. A lost frame, hidden destination or unreachable return blocks acceptance regardless of task time. Separately ask three Mermaid authors to add an interior to another node and rename its visible label. If two need help, revise the syntax. No results yet.

## Scope and precedent

Prove the interaction in [Plan 02](../Plans/02-static/02-feasibility.md) and verify it across hosts in [06d](../Plans/03-motion/06d-nested-diagrams.md). Ship one rooted hierarchy per adjacent set of fences, one interior per node or named group and independent stories. Leave cross-file references, shared children, automatic camera tours and synchronized timelines for separate decisions.

[Structurizr](https://docs.structurizr.com/server/diagrams/viewer) connects elements to more detailed diagrams on double-click. Test visible, single-action entry here so it is discoverable on touch screens. The [W3C navigation example](https://www.w3.org/WAI/ARIA/apg/patterns/treeview/examples/treeview-navigation/) explains the keyboard cost of a full tree widget. Start with the simpler disclosure pattern for the outline.
