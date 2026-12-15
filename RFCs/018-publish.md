# RFC 018 · Build documents and publish through remark

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Implementation · Rank 6

| Scheduling | Agreement |
| --- | --- |
| Requires | [014](014-documents.md), [016](016-render.md) |
| Can run alongside | [017](017-player.md), [019](019-explorer.md) |
| Directly unblocks | [020](020-reader.md) |
| Owns | `src/markdown/prepare and src/markdown/remark` |
| Product plans | [06](../Plans/03-motion/06-publishing.md) · [P2, P5, P6, P7, P11](../Product.md#what-ships) |

Produce static articles through a shared document preparation function and `remarkRelay`. Site builds need stable HTML before browser enhancement exists. Keep document traversal independent of the explorer so this work can proceed alongside browser playback.

## Validation for authors and agents

- [ ] Define a versioned, rendering-independent document validation result and a JSON build report. Test malformed Markdown, selection and repair ranges in both adapters. Follow the [shared validation plan](../Plans/03-motion/06e-validation.md).

## Pipeline

- [ ] Accept normalized blocks from the document module. Check size limits before compiling. Resolve connected roots before final measurement. Join parsed metadata with the core renderer through its supported internal entry. Preserve per-block positions and one deterministic instance prefix for every figure.
- [ ] Emit safe figure nodes, one [015-encoded index](015-payload.md) per connected root and all titled explanations in source order. Include static hierarchies. Repeat the [009 mixed-root and fallback cases](009-proof.md#first-integration-checks) in strict and interactive modes. Preserve unrelated code, prose and unmarked Mermaid. Transform only once before the existing Mermaid handler. Respect host sanitation and avoid enabling arbitrary raw HTML.
- [ ] Provide strict build and interactive result policies for the same errors. A selected failure rejects a build with file and range. Interactive callers receive a diagnostic at the affected block and valid siblings. Incompatible static content remains readable when scripts fail.
- [ ] Track obsolete work via caller cancellation. Bound compilation concurrency and report cold and warm cost on the mixed document. Keep generated data local.

## Acceptance

Use the [publishing proof](../Plans/03-motion/06-publishing.md) for both selection modes. Compare [the mixed file](../Examples/relay-walkthrough.md) with repeated copies and nested quotes. Remove a marker and verify a hard error. Test independent and connected roots, light/dark themes, no scripts, static print and a plain HTML consumer. Compare SVG text and ordered outcomes byte for byte where inputs match.

**Exit evidence.** Supply a clean remark consumer, static HTML, error records and a host-independent document result. Connect the browser bootstrap in the reader phase and repeat through the actual package at candidate assembly.

Record the decision and checks in `evidence/018/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
