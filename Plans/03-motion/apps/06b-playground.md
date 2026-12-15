# 06b · Paste Markdown and get a diagram

**Start after [020](../../../RFCs/020-reader.md).** Use a session harness while the Read view and extension develop. Deliver P9 in the same static web app. A first-time visitor can get a result, inspect an event and leave with reusable Markdown or a still.

## Work

- [ ] Paste the [shop](../../../Examples/shop.md) as a document. Offer Edit this view, Copy system and named single-view SVG export. Check whitespace, paths, separation between fences, stale drafts and source ranges on copy and repair. Verify the integrated journey in [06d](../06d-nested-diagrams.md).
- [ ] Implement the [Playground workflow](../../../Apps.md). Offer an editable default, scenario picker, immediate local rendering and source-positioned repairs. Detect bare graph, single fence and article input without dropping prose. Preserve unsaved text when switching examples or documents.
- [ ] Reuse the reader for a whole document. Edit a chosen diagram by its original range and document revision. Preserve outer fence style, indentation, quote markers, line endings and unrelated text. Reject a stale edit if its target has changed. Make edits reversible.
- [ ] Preserve selected step by ID on valid edits. Handle slow old results and invalid newer edits, including when the author switches to another document. Show the last good result only for the same block and label it stale.
- [ ] Add Copy Markdown, Copy explanation, Download SVG and revised document download. Name the exact still, theme and layout before exporting. Provide a copy fallback if the clipboard is unavailable. Use a static build that works on a subpath without a rendering backend.
- [ ] Review the source pane, preview, error and mobile switching states against [DESIGN](../../../DESIGN.md). Verify keyboard reachability, focus restoration and the available width inside a split pane.

## Proof

Paste the plain checkout graph, copy its marked fence and paste the result back twice. Confirm exactly one marker, identical topology and no player. Paste Foreman, select `held`, rename a worker and export the selected still. Repeat with the nonposter `resume` after playback advances. Inspect actual SVG contents and the explanation. Test the [detached child and complete system copies](../../../Apps.md#walkthrough-for-acceptance). Open the downloaded SVG without a connection. Check that a broken edit cannot export stale output.

Edit the middle block of [the fixture](../../../Examples/relay-walkthrough.md). Compare the downloaded file outside that block byte for byte, including CRLF in a second run. Test two identical blocks, clipped clipboard permissions, failed download, closing a dirty document and a 360 px viewport. Inspect requests, browser storage and URLs for pasted content.

**Exit.** Supply the tested editor for [024](../../../RFCs/024-candidate.md). Run the [pilot](../../../Quality-bar.md) on that frozen build in [026](../../../RFCs/026-pilot.md). Collect unbranded R1 rankings before showing the player or guide. Time R5 on a plain first paste, then run R2 in the actual Playground. Retain a deployable static build locally.
