# RFC 015 · Scene and view index verification

Astra · 15 December 2026 · [RFC](../../RFCs/015-payload.md) · [API](../../src/payload/index.ts)

The v1 decoder accepts prepared JSON for a single figure or a single connected root. It returns immutable copies. A rejection returns `E_PAYLOAD`, a field location and a repair. The host keeps the original HTML. The decoder never mutates a page.

## Boundary

- A [scene](scene.json) carries the two layouts, graph, entry checkpoints, ordered phase writes, focus memberships and transcript. [This graph](fixture.mmd) acquires and releases a lease over two steps. Its reply goes back over the original route. The sampler can start at either step without running the other.
- A [view index](index.json) carries the actual static Platform root and two nested diagrams. A root scope uses up to 124 letters, digits, hyphens and underscores and starts with a letter. Append `-v` and the zero-based source ordinal for each figure. Parent paths must already exist. The validator derives outside neighbors and counts from the graph, including group destinations.
- Both formats require version 1. Only the `system-1` metrics profile is recognized. Pass the figure's own profile to `decodeScene(text, expectedMetrics)` during enhancement. Each schema rejects unknown fields, including locations and engine records. Bump the version for any wire change. Ship a reader for that version before the compiler emits it. An older reader leaves the static HTML in place.
- The 2 MiB UTF-8 ceiling applies to each encoded record before JSON parsing. The [language limits](../../Language.md#diagnostics-and-limits) bound graph and timeline tables. An index has at most 50 views. Geometry permits 512 points per route and dimensions up to 65,536 CSS pixels. Revisit these transport limits if real valid examples exceed them. The wire form escapes HTML raw-text delimiters for inert script bodies. It requires separate escaping in attributes.

## Reproduce from the project root

```sh
npm ci
npm run build
node --test tests/payload.test.mjs tests/markdown.test.mjs
node evidence/015/verify.mjs
cat src/payload/*.ts | shasum -a 256
```

Node 24.21.0, TypeScript 5.9.3, esbuild 0.25.5, Playwright Core 1.63.0, headless Chromium 153.0.8010.12 on macOS. Install the matching Chromium build if needed. The digest of the concatenated payload TypeScript files was `3f0f61e506ce5b9abf40c584a2726c49895f4d5268f12d6a246c08636c5deaff`.

The [44 codec tests](../../tests/payload.test.mjs) passed alone by name and together. The combined Markdown and payload run passed 60 tests. Corrupt and incompatible examples are independent changes to the saved scene and index in the test matrix. Each rejection checks the entire diagnostic on each side of the wire.

The [browser check](verify.mjs) compared all fields of 14 scenes and one index. It reads the compiled HTML payload on stories and feeds the encoded scene directly for static diagrams. Chromium and Node agreed on the output, including a 24-node graph with 40 steps of four phases and six sends per phase. A raw closing script tag stayed inert. A mismatched profile left the same HTML under a `default-src 'none'` policy. The test injects the decoder through the browser test harness. It checks data handling only. Loading an external bootstrap under site policy and verifying live DOM targets belong to 017–019.

| [Byte report](bytes.json) | Raw | Gzip |
| --- | ---: | ---: |
| Browser decoder for both formats | 15,632 | 6,438 |
| Checkout scene | 4,734 | 1,178 |
| rr scene | 19,723 | 3,122 |
| Platform root scene | 20,850 | 3,185 |
| Static Platform index | 3,445 | 681 |
| 160-phase scene | 224,497 | 8,301 |

The import check permits only the payload modules, shared contract and pure story account, sample and write modules. This IIFE includes a wrapper around the two decoders. The [ESM report](../010/imports.json) measures a different entry and format. These numbers exclude the player, layout engine, HTML and CSS. They do not establish the total enhancement cost. The decoder compares the complete regenerated account against the supplied transcript, including the final writes. It cannot authenticate the sender.

## Negative controls

In isolated Node processes, a module load hook changed one built rule at a time in memory. Removing the checkpoint comparison made all three state, detail and owner corruption tests fail. Allowing foreign figure IDs, ignoring route distances, losing immutability, skipping raw-text escaping, ignoring host metrics and dropping ownership routes from focus each failed the corresponding test. Skipping outside-neighbor verification failed both the group and node cases. Accepting rejected payloads failed 41 cases. Refusing healthy inputs failed all 44. Removing the hook restored the passing results without editing the source or package output.
