# Phase 1 architecture and product review

The ce:code-reviewer agent recommended **Revise** on the first motion pass. The compiler, measured layout and SVG player were a credible direction for the next integration proof. Phone comprehension, navigation and the separation between compiler and reader needed work. The reviewer ran the 69 checks then in place and exercised the real preview in Chromium.

The changes below followed that review. The expanded suite passed 75 checks. The reviewer has not independently signed off on the fixes. The product decision remains with the owner.

## Fixes available for QA

| What the reviewer reproduced | Change and verification |
| --- | --- |
| Foreman's two deliveries looked identical when the board and worker were offscreen. | The sticky list shows each named hop's outcome and the affected state. Compare [Answer at 11.60 s](answer.png) with [Resume at 12.30 s](resume.png). The first leaves the worker waiting. |
| Shop's return arrow said Charge while carrying Paid. | The [reply at 8.10 s](paid.png) takes over the existing label slot. Seeking away restores Charge. The original slot constrains the message width. Longer labels remain in the delivery list. |
| Back and resizing advanced a delivery selected under reduced motion. | [Playback](../../../proof/poc/public/clock.mjs) distinguishes remounting an inspected frame from a live preference change. Back preserves Retry at 7.10 s. Reflow preserves Answer at 11.60 s. |
| A motion preference change inside Payments missed the hidden parent. | The [view](../../../proof/poc/public/view.mjs) also observes the preference while the parent clock is absent. Switch reduced motion on and off inside Payments after leaving at 350 ms. Back returns paused at 700 ms. |
| Keyboard focus remained below the viewport after rendering or hiding playback. | Explicit Render focuses the diagram or diagnostic. When motion controls disappear, their focus moves to the visible current step. |
| Desktop stayed in a phone layout error after widening. | The editor measures the available column while the diagram is hidden. Switching widths retries the unchanged submitted source. Unsaved edits stay in the editor. |

The [browser regressions](../../../proof/poc/test/review.test.mjs) and [route assertions](../../../proof/poc/test/draw-regressions.test.mjs) failed on the reviewed build and passed with the fixes. These checks use the real compiler, preview and Chromium. The [motion tests](../../../proof/poc/test/motion.test.mjs) also drive the animation clock deterministically.

## Before reusing the foundation

Keep the private proof small. Carry the following decisions into the existing work.

- **Reader evidence in [008](../../../RFCs/008-readers.md).** Ask a reader when the worker can resume and which system is still waiting when Paid is in flight. Verify the answers on a phone without prompting the reader to watch a specific location. Check whether Back preserves their sense of place.
- **Isolation in [009](../../../RFCs/009-proof.md).** The proof uses document-wide IDs and one static child. Mount two Shop figures, traverse separate histories and change motion preference during a visit. Verify each parent position, focus destination and single delivery independently.
- **Geometry in [009](../../../RFCs/009-proof.md).** Resize currently posts to the local compiler. Label fit and path distances depend on the live SVG. Prepare width variants, distances and callout choices with layout. Disconnect the compiler, resize, seek and compare the player with an exported still.
- **Portability in [009](../../../RFCs/009-proof.md) and [010](../../../RFCs/010-foundation.md).** The proof accepts bare `a[team@dev]` and `a -->|support@example| b`. Add these cases and a quoted rectangular control to the [portable label](../../../Language.md) comparisons. Isolate the research scanner, metrics and sampler behind browser-safe interfaces before committing to a public contract.

No reader study, physical-device validation or production library changes were part of this revision.
