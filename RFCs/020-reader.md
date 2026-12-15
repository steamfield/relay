# RFC 020 · Expose the embeddable Markdown reader

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Implementation · Rank 8

| Scheduling | Agreement |
| --- | --- |
| Requires | [018](018-publish.md), [019](019-explorer.md) |
| Can run alongside | This RFC joins or opens a workstream. No independent RFC overlaps it. |
| Directly unblocks | [021](021-read.md), [022](022-playground.md), [023](023-vscode.md) |
| Owns | `src/reader and browser bootstrap` |
| Product plans | [06](../Plans/03-motion/06-publishing.md), [06a](../Plans/03-motion/apps/06a-reader.md) · [P5, P6, P7, P8, P11](../Product.md#what-ships) |

Make the reusable reader the only product entry that owns a complete Markdown article. Expose `renderMarkdown` and `mountReader` from `src/reader`. Keep file pickers, editor APIs and save policy in their hosts.

## Validation for authors and agents

- [ ] Coordinate stale diagnostics, related locations and revision-checked repairs. Preserve healthy siblings. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Runtime ownership

- [ ] Parse the supported Markdown subset and render inert prose through the same document preparation used by remark. Preserve the existing host policy for ordinary diagrams. Use escaped code for unrelated blocks without a handler. Block raw HTML, remote image loads and document scripts in the standalone reader.
- [ ] Mount independent stories individually and each connected root exactly once. Keep source locations and editable ranges in the authoring result only. Export the precompiled bootstrap without the authoring compiler. Share behavior with the generated site example.
- [ ] Measure cold local compilation separately for opening raw Markdown. Use the browser execution path chosen in [010](010-foundation.md). Verify an article with no selected diagrams avoids layout loading and that a precompiled page never fetches the engine.
- [ ] Provide one revision owner per document session. Check document, revision, block identity and operation before accepting asynchronous results. Propagate cancellation to queued and in-flight work where supported. Discard obsolete completions even when cancellation loses the race. Bound concurrency, favor visible work and dispose previous controllers before replacement.
- [ ] Distinguish an unreadable new document from an invalid edit. Keep the former document available on open failure. Permit a stale render only for a known previous block with a visible warning and disabled export.

## Acceptance

Repeat the [009 document cases](009-proof.md#first-integration-checks) through the mounted reader, including two identically named roots in one article, a damaged branch and a repair. Check that unrelated playback and navigation stay intact. Mount the [mixed example](../Examples/relay-walkthrough.md) twice. Break the middle block, then repair it while an older slow result finishes. Verify surrounding prose, independent playback and exact positions. Exercise a nested child failure, hidden tab, malformed payload, removal and repeated destroy. Confirm the precompiled site loads neither compiler nor Markdown parser.

**Exit evidence.** Supply the embedded example, server/browser comparison, replacement race traces, import reports and the author-session contract for independent web and editor work. Record article performance at the documented bounds, including 50 near-limit selected blocks in a 2 MiB article. Reject a 51st block or one extra document byte before any layout. Reject a 32 KiB plus one byte block before graph work. Check both host sanitizers with authored HTML and SVG alongside trusted generated figures.

Record the decision and checks in `evidence/020/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
