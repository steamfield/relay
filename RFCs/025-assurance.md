# RFC 025 · Verify quality, accessibility and cost

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Release work · Rank 11

| Scheduling | Agreement |
| --- | --- |
| Requires | [024](024-candidate.md) |
| Can run alongside | [026](026-pilot.md) |
| Directly unblocks | [027](027-release.md) |
| Owns | `engineering review of the frozen revision` |
| Product plans | [07](../Plans/04-release/07-quality-review.md) · [P0 through P11](../Product.md#what-ships) |

Evaluate the immutable candidate against the [quality floor](../Quality-bar.md#reference-floor) and [engineering targets](../Architecture.md#proposed-engineering-checks). Use dedicated reviewers so the pilot participants stay unexposed.

## Validation for authors and agents

- [ ] Run the shared malformed Markdown suite and the unaided author and agent repair exercise. Record original errors, resulting edits and revalidation. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Review matrix

| Area | Required run | Failure response |
| --- | --- | --- |
| Visual craft | Designer and engineer compare rr and Foreman at 360 and 1120 px independently. Record the [actual slot and effective text sizes](../evidence/phone/README.md). Include 720 px, real page margins, both themes, grayscale, platform interiors, billing and an unseen graph. | Any below-floor cell requires a reusable fix and repeat comparison. |
| Accessibility | Chromium, Firefox and WebKit at 320, 360, 720 and 1120 px. Include 200% zoom, keyboard, screen reader, forced colors where supported, reduced motion, print, no scripts and a real phone. | Record the failed task with its exact state and route it to the owning module. |
| Lifecycle | Rapid edits, double mount, visibility changes, failed enhancement, detached roots, repeated teardown and stale exports. | A leaked clock, redirected edit, missing explanation or inaccessible return blocks release. |
| Data boundaries | Inspect offline requests, storage, document URLs, diagnostic handling, untrusted content and the editor bridge using synthetic inputs. | Stop on unintended disclosure, execution or out-of-scope file access. |

Replace one original illustration in an isolated local copy of an rr or Foreman page. Keep the page navigation, copy, type, theme and actual container width unchanged. Retain the integration diff and original and replacement captures at phone and desktop widths. Apply every [reference criterion](../Quality-bar.md#reference-floor) in context. A fixture-specific style, coordinate or component fails this check. Leave the original checkout and deployed site untouched.

Measure cold start separately. Run 30 warm compiles per canonical story with both layouts and target p95 below 250 ms. Measure browser entry below 35 KiB gzip including the clock, reporting CSS, per-figure data and explorer costs separately. At 60 Hz sample ten full runs with two figures and target p95 updates below 8 ms. Verify zero callbacks after suspension or teardown.

**Exit evidence.** Submit the candidate digest, raw timings, frame traces, paired captures and per-cell decisions. Document the cost and disposition of each budget miss. Performance cannot compensate for a failed reference or accessibility task.

Record the decision and checks in `evidence/025/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
