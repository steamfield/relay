# RFC 011 · Parse graphs and Relay commands

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 4

| Scheduling | Agreement |
| --- | --- |
| Requires | [010](010-foundation.md) |
| Can run alongside | [012](012-story.md), [013](013-geometry.md), [014](014-documents.md), [015](015-payload.md) |
| Directly unblocks | [016](016-render.md) |
| Owns | `src/source` |
| Product plans | [03](../Plans/02-static/03-source-and-story.md) · [P1, P2, P7](../Product.md#what-ships) |

Build the single-block parser in `src/source`. It accepts a graph body and returns an immutable graph, ordered actions, optional view metadata and original source spans. Document grouping stays in the Markdown module.

## Implementation

- [ ] Use a bounded, DOM-free scanner and the [two pinned development oracles](https://github.com/steamfield/relay/blob/research-archive/evidence/003/README.md). Follow the [language contract](../Language.md). Retain raw offsets while normalizing line endings. Scan bounded tokens, labels and full-line comments. Enforce input size before graph work. Separate the graph, marker, metadata and step phases.
- [ ] Resolve declarations, group membership, directed edges, optional reverse traversal, resource and row references. Preserve spelling, direction and authored weight. Compute static emphasis once for the entire graph. Keep runtime ownership out of this result.
- [ ] Reject a second explicit declaration of a node with `E_CONFLICT` at both ID ranges. Accept bare references to that node. Reject duplicate and unsupported forms with one-based ranges, stable codes, a repair and the prior declaration when applicable. Suppress cascading diagnostics from a broken declaration. Defer state-dependent conflicts to the timeline compiler.
- [ ] Return a recoverable, positioned view declaration independently of body diagnostics when the declaration is unambiguous. Classify recognized outside-subset forms separately from malformed syntax. Test [compact arrows and label punctuation](https://github.com/steamfield/relay/blob/research-archive/evidence/003/README.md#cross-parser-cases) against both pins, comparing text as well as acceptance.
- [ ] Emit the same record for the browser and Node. Keep any development oracle outside the shipping imports.

## Acceptance

Run [the platform](../Examples/platform.md), [shop](../Examples/shop.md), all stories and the [language limits](../Language.md#diagnostics-and-limits). Assert full normalized results, including labels, group order, source spans, kinds and both directions of a pair. Exercise blank and wrong-type input, unknown enums, stale references, duplicate ownership targets, tabs and CRLF.

Run the [keyword matrix](https://github.com/steamfield/relay/blob/research-archive/evidence/003/keywords.json) on declarations, later bare references, groups and quoted labels. Preserve the original graph semantics when comments are removed. Reject `click --> n` even if an oracle returns a successful empty graph. Allow `style_id["style"]` and check every reference after a repair. Use browser-safe UTF-8 length checks in place of the spike’s Node Buffer.

Change a worker label without changing its ID and verify all original references still resolve. Remove an ID and check the exact diagnostic. Swap equal branches and lengthen a retry path. Neither change can transfer emphasis.

**Exit evidence.** Keep the compatibility matrix and complete error snapshots. Feed real parser output to the agreed contract assertions and record any changes needed by the integration owner.

Record the decision and checks in `evidence/011/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
