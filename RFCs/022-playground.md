# RFC 022 · Build Playground and export

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Implementation · Rank 9

| Scheduling | Agreement |
| --- | --- |
| Requires | [020](020-reader.md) |
| Can run alongside | [021](021-read.md), [023](023-vscode.md) |
| Directly unblocks | [024](024-candidate.md) |
| Owns | `apps/web/playground` |
| Product plans | [06b](../Plans/03-motion/apps/06b-playground.md) · [P5, P7, P9, P11](../Product.md#what-ships) |

Implement the editable browser surface in `apps/web/playground` against the reader’s session contract. A standalone harness supplies the open document and captures replacements. This keeps source editing independent of the file-picker implementation.

## Validation for authors and agents

- [ ] Provide source jumps, verified repair previews and copyable JSON for agents. Rerun validation on the edited revision. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Work

- [ ] Detect a bare graph, a complete fence or a document using structural parsing. On ambiguity preserve the full input. Show a live result without a Run button. Keep source range diagnostics beside the editor. Treat a literal nested example as prose.
- [ ] On success restore the selected step by ID paused, otherwise use the poster. On invalid input label the previous valid result and disable stale actions. Reject delayed messages for a replaced document or earlier revision. Preserve cursor and focus through narrow Source and Preview switches.
- [ ] Implement Copy Markdown with exactly one marker for plain graphs. Make Copy system the portable default for connected views. Retain the entire adjacent run with original separators. Warn that an unchanged child fence requires its parent. Test detached and full-run paste in a new document. Edit this view preserves delimiters, indentation, quote markers, line endings and all bytes outside the target. Require explicit application to the host session.
- [ ] Export the selected settled outcome or poster, displaying path, theme and layout. Playback position alone cannot change the output. Include ordered explanation copy, clipboard fallback, download retry and return to the original location.

## Acceptance

Run [the author proof](../Plans/03-motion/apps/06b-playground.md). Rename a worker, select `resume` and advance playback. Inspect the nonposter SVG and explanation offline using the [cross-host cases](../Apps.md#walkthrough-for-acceptance). Edit two identical blocks separately. Repair an invalid nested path while an earlier valid result arrives late. Compare the full revised Markdown including CRLF. Test at 360 px and under a deployment subpath. Record cold first paste including engine load and warm edit latency separately. During a slow layout keep typing responsive and reject a late success or error after replacement.

**Exit evidence.** Supply the editor module, round-trip fixtures and export samples. Use internal rehearsals only until the release candidate is frozen. The formal R1 comparison precedes exposure to this editor.

Record the decision and checks in `evidence/022/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
