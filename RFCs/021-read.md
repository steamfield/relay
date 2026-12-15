# RFC 021 · Build the browser Read view

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Implementation · Rank 9

| Scheduling | Agreement |
| --- | --- |
| Requires | [020](020-reader.md) |
| Can run alongside | [022](022-playground.md), [023](023-vscode.md) |
| Directly unblocks | [024](024-candidate.md) |
| Owns | `apps/web/read and web shell` |
| Product plans | [06a](../Plans/03-motion/apps/06a-reader.md) · [P5, P7, P8, P11](../Product.md#what-ships) |

Deliver the browser Read entry and local file workflow in `apps/web/read`. The web app owns one active Markdown document. Opening a file never writes over it. Use the reader session and a test substitute for the Edit action so Playground can be developed independently.

## Validation for authors and agents

- [ ] Show the offending source line and a copyable explanation even when no diagram was selected. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Work

- [ ] Accept paste, file picker and drop. Validate size and UTF-8 before replacing the current document. A cancelled, empty, invalid or oversized selection has a specific outcome. Protect unsaved work when changing examples or files.
- [ ] Display the article with inline figures, accessible heading and line-range navigation, and local source inspection on request. Maintain scroll and focus when the active story changes or the reader returns from editing.
- [ ] Issue Edit requests containing document revision, block identity, range and return anchor. Apply only explicit current-revision replacements. Offer a separate revised Markdown download. Keep imported contents in memory with no remote rendering, history service or document-bearing URL.
- [ ] Supply the web shell, read-only embedded example and static build entry. Reserve a mount location and a typed action for Playground. The candidate integrator connects the real module.

## Acceptance

Open [mixed Markdown](../Examples/relay-walkthrough.md), [a connected story](../Examples/shop.md) and a prose-only file. Verify untouched code, working controls, local recovery on malformed input, print order and return to the same place. Switch files during parsing and close a dirty document. Inspect storage, requests and links for imported content. Test an article column on a large screen and a phone.

**Exit evidence.** Retain a local static build, browser observations and exact session transitions for successful, cancelled and failed opens. Demonstrate the Edit handoff using the contract sample.

Record the decision and checks in `evidence/021/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
