# RFC 024 · Integrate and freeze a release candidate

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Release work · Rank 10

| Scheduling | Agreement |
| --- | --- |
| Requires | [021](021-read.md), [022](022-playground.md), [023](023-vscode.md) |
| Can run alongside | This RFC joins or opens a workstream. No independent RFC overlaps it. |
| Directly unblocks | [025](025-assurance.md), [026](026-pilot.md) |
| Owns | `integration tests and local candidate build` |
| Product plans | [06](../Plans/03-motion/06-publishing.md), [06a](../Plans/03-motion/apps/06a-reader.md), [06b](../Plans/03-motion/apps/06b-playground.md), [06c](../Plans/03-motion/apps/06c-vscode.md), [06d](../Plans/03-motion/06d-nested-diagrams.md), [07](../Plans/04-release/07-quality-review.md), [08](../Plans/04-release/08-package-and-handoff.md) · [P6, P7, P8, P9, P10, P11](../Product.md#what-ships) |

Assemble one reproducible revision of the library, static web app, example site and extension. This is the first point at which all three app owners must use each other’s actual builds.

## Work

- [ ] Wire Read and Playground through the shared session contract. Remove test stand-ins from production bundles. Confirm one writer owns edits and one controller owns each mounted root. Carry a document through Read, editing, explicit replacement, download, VS Code, reopening and a real remark build.
- [ ] Run the [portability walkthrough](../Apps.md#walkthrough-for-acceptance) on both the mixed article and the nested shop. Compare the exact source, boundaries, selected still, theme, message direction, ownership, transcript and diagnostics. Opening another application resets playback to the authored poster.
- [ ] Produce a local candidate package, zipped web build, VSIX, static example, one-page author guide and install README. Use packaged imports in clean consumers. Verify export names and types, supported runtimes, offline behavior, base paths, content policy and licenses. Exclude experiments, original recordings, other private files and mocks.
- [ ] Test the installed VSIX with a clean cache and a host-level offline environment. Cover trusted and Restricted Mode, live disable and reload with an open panel, then removal. Confirm stock preview survives. The [lab test](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md) covered only webview offline emulation and cold removal of development extensions.
- [ ] Repeat the [nonposter export and detached child cases](../Apps.md#walkthrough-for-acceptance) in both apps. Inspect actual SVG labels and outcomes. An exporter that always returns the poster must fail.
- [ ] Prepare the materials for [026](026-pilot.md) with internal testers. Pin the three plain graphs at both widths, comparative renderer versions and unbranded ballots. Prepare three unseen recovery variants per reference, a practice story and equivalent accompanying text. Check comparable facts, timing, widths and answer keys across tools. Include a plain first-paste task that does not reveal the R2 solution and a single timed Shop journey. Keep release participants unexposed. Freeze the tested materials and scoring instructions with the candidate.
- [ ] Freeze revision or source digest, lockfile, artifact hashes, fixtures, test environments, fonts, baselines and task scripts. Record all remaining known limitations. Keep the frozen materials available without uploading them.

## Acceptance

Install all outputs in clean environments and follow the complete author path with internal testers. Disable scripts, fail one player payload and remove the extension. Confirm the readable fallback and working neighboring figures. Test an invalid edit arriving during an active navigation transition.

**Exit evidence.** Hand the same manifest to the engineering review and pilot owners. A change to any artifact produces a new manifest. Identify which tests and participants need replacement before combining results. Candidate assembly conveys no publishing permission.

Record the decision and checks in `evidence/024/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
