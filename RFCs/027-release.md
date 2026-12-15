# RFC 027 · Prepare distribution and rollback

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Release work · Rank 12

| Scheduling | Agreement |
| --- | --- |
| Requires | [025](025-assurance.md), [026](026-pilot.md) |
| Can run alongside | This RFC joins or opens a workstream. No independent RFC overlaps it. |
| Directly unblocks | [028](028-obsidian.md), [029](029-vitepress.md) |
| Owns | `distribution artifacts and guides` |
| Product plans | [08](../Plans/04-release/08-package-and-handoff.md) · [P0, P6, P7, P8, P9, P10, P11](../Product.md#what-ships) |

Hand off reproducible local distributions only when both review records refer to the same candidate. A new build after review needs its own manifest and an explicit account of affected checks.

## Required decision

Require an explicit pass against [Plan 07](../Plans/04-release/07-quality-review.md) for all P0–P11 and R1–R6 on one manifest. Include both R1 votes per graph and width, timed R2 and R5, R3 and the separate recovery speed and accuracy gates, clean R4 installs, R6 return and the real-page comparison. Require a recorded disposition for each performance miss. A failed, missing, excluded without replacement or stale result blocks distribution. Route it to its owner, repeat affected checks against a new manifest if artifacts change, and record the basis for any retained evidence.

## Release procedure

- [ ] Verify the exact package, web build, example site and VSIX hashes against the [release review](../Plans/04-release/07-quality-review.md). Resolve naming, licensing, minimum supported versions, dependency notices, schema compatibility and owner decisions. Keep separate records for measured support and planned integrations.
- [ ] Test the packaged quick start in clean Node and browser consumers. Show a plain graph first, then a stepped story, marked fences, connected views, boundary IDs, editing, exports, accessibility and cleanup. Include ordinary Mermaid fallbacks, paired stills and text. Clearly identify any unverified GitHub rendering.
- [ ] Confirm that stripping the adapter leaves readable Markdown. Simulate an older browser payload and restore static output. Rehearse replacing the web assets atomically and reinstalling or removing the VSIX. For a first installation, removal and a plain Mermaid rebuild are the rollback route.
- [ ] Record how to revert each artifact independently, regenerate prepared pages and recognize a stale client. Verify a failed release cannot strand a document requiring remote conversion. Retain the previous checked artifacts if any.

**Exit evidence.** Supply a distribution manifest, installation and rollback transcripts, support matrix, change notes and unresolved limitations. Any factual, accessibility, privacy or reference-quality failure returns to the owning RFC and a new candidate. [Plan 08](../Plans/04-release/08-package-and-handoff.md) ends at local readiness. Registry publication, Marketplace submission and web deployment require separate authorization.

Record the decision and checks in `evidence/027/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
