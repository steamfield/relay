# RFC 026 · Run the product acceptance pilot

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Release work · Rank 11

| Scheduling | Agreement |
| --- | --- |
| Requires | [024](024-candidate.md) |
| Can run alongside | [025](025-assurance.md) |
| Directly unblocks | [027](027-release.md) |
| Owns | `pilot materials and anonymized results` |
| Product plans | [06b](../Plans/03-motion/apps/06b-playground.md), [06c](../Plans/03-motion/apps/06c-vscode.md), [06d](../Plans/03-motion/06d-nested-diagrams.md), [07](../Plans/04-release/07-quality-review.md), [08](../Plans/04-release/08-package-and-handoff.md) · [P0 through P11](../Product.md#what-ships) |

Run [the release protocol](../Quality-bar.md#release-pilot) on the same frozen candidate as engineering review. Use separate fresh groups of five authors, five readers and five navigation participants. Exclude anyone who saw a solution for the relevant exercise. Keep individual unsuccessful trials in the record.

## Order within each cohort

1. Authors first perform blind R1 at 360 and 1120 px. Use the frozen materials from 024. Randomize stock Mermaid, Beautiful Mermaid and Relay for each unannotated graph. Record each author’s full ranking with ties and derive both pairwise votes. A tie counts toward neither win. Require four of five over stock and three of five over Beautiful Mermaid on each graph and width. Record ties and repeated complaints.
2. Start the R5 timer on first paste of a plain graph in a clean session. Hide all worked solutions until R2 ends. Offer no help during either timed task. Four of five need a diagram within 30 seconds. Then run R2 using the one-page guide. Four of five must complete the wait, confirmation, retry and rename within ten minutes each. One author tries an unfamiliar fan-out. Another performs R4 on clean Markdown and HTML consumers. Complete the [cross-host journey](../Apps.md#walkthrough-for-acceptance) with the packaged artifacts.
3. Readers first answer both R3 questions per reference. Require four of five correct within 45 seconds on each. Only then run the matched unseen recovery variants and the speed and accuracy checks in the protocol. Record excluded or unmatched trials separately.
4. Navigation participants complete [the R6 shop task](../specs/2026-12-14-nested-diagrams.md) without hints. Use one continuous 90-second timer across both prompts and the return. Four of five must visit Retries and Orders, locate the queue, worker, delay and closing event, then restore the original Shop poster unaided. Check exact paused return and keyboard access independently.

## Decision

Record candidate hash, method, width, time, first action, answer and failure reason without personal identifiers. A missing participant, unmatched comparison or missed threshold keeps the pilot open. Record the failed results before repeating the affected work. When an artifact changes, repeat affected tasks with unexposed participants.

**Exit evidence.** Submit a result for every R1–R6 criterion including the recovery comparison. Attribute failures to the responsible RFC. One strong graph cannot compensate for a failed width on another.

Record the decision and checks in `evidence/026/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
