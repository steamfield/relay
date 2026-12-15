# 07 · Decide whether the result deserves to ship

**Start on the [frozen candidate](../../RFCs/024-candidate.md).** The [engineering review](../../RFCs/025-assurance.md) and [pilot](../../RFCs/026-pilot.md) can run concurrently. Include the [06d](../03-motion/06d-nested-diagrams.md) journey. The question is whether the generated work belongs alongside the custom landing pages. Run this review with untouched library defaults, including the third diagram.

## Work

- [ ] Confirm the generated platform and both interiors still meet the [Plan 02](../02-static/02-feasibility.md) criteria on this build. Compare default unmarked graphs separately from explicitly weighted ones. Collect formal R6 in [026](../../RFCs/026-pilot.md) with fresh readers. Repeat affected trials if navigation or rendering changes after freezing. Send any loss of location, focus or frame back to [06d](../03-motion/06d-nested-diagrams.md).

- [ ] Verify the [024 manifest](../../RFCs/024-candidate.md) against the candidate, fixture sources, versions and screenshots used for review. Record renderer settings and environments. Verify that no consumer supplies private CSS, coordinates, timing hooks or fixture-specific overrides.
- [ ] Repeat the [quality review](../../Quality-bar.md) in full. Compare motion against the originals at normal speed and while inspecting the decisive frames. Complete each rubric cell and record all dissent. Collect both R1 pairwise preferences from complete rankings in 026 on the frozen build. Earlier Playground exercises count only as rehearsals. Run [R3](../../Product.md) with five fresh readers, then matched recovery tasks on unseen variants with those readers. Include Beautiful Mermaid and Cinegram in their respective tasks.
- [ ] Test the [design requirements](../../DESIGN.md) in Chromium, WebKit and Firefox across the specified widths, both themes, 200% zoom, keyboard only, reduced motion, forced colors where supported, print and no scripts. Try an actual phone. Check screen-reader reading order, action names and announcement frequency manually as well as automated accessibility checks.
- [ ] Measure [performance budgets](../../Architecture.md) using the packaged browser entry. Check layout stability when captions wrap and fonts arrive. Verify idle pages do no repeated animation work.
- [ ] Give one of the R2 authors a new fan-out story and ask them to use the public guide. Review the output at 360 and 1120 px. Log any workaround requiring a design or implementation skill.
- [ ] Substitute a generated diagram into a local copy of a real reference page and compare it at the original content width on desktop and phone. Keep the checkout and deployed page unchanged. Retain the style and integration diff with the measurements.
- [ ] Complete [R5](../../Apps.md) with all three packaged surfaces. Compare captions, order, owners, refusal marks, source positions, transcript, selected export and behavior in narrow panes. Require the real mixed Markdown document to work with no host-specific author edits. Verify no imported source leaves Relay-controlled processing. Check stale-result recovery on rapid edits and close/reopen.

## Review record

For each requirement save the tested build, observation, expected result, pass or miss and the evidence location. Record each user task's time, answer and recovery, without identifying participants. Label missing evidence “untested”. Compare medians only after checking accuracy. Retain the exact candidate for a repeat.

Route visual misses to [04](../02-static/04-layout-and-components.md), state or syntax errors to [03](../02-static/03-source-and-story.md), interaction problems to [05](../03-motion/05-playback.md) and publishing defects to [06](../03-motion/06-publishing.md). Send application issues back to the [reader](../03-motion/apps/06a-reader.md), [Playground](../03-motion/apps/06b-playground.md) or [VS Code](../03-motion/apps/06c-vscode.md) plan. If the problem is in the chosen direction, return to [01](../01-design/01-claude-mocks.md). Add a failing case before each engineering fix and repeat affected comparisons.

**Exit.** The quality floor, preference, control, portability and comprehension targets pass. Resolve accessibility and factual errors. Record the decision for each budget miss. An incomplete study is pending, never a pass. Proceed to [08](08-package-and-handoff.md).
