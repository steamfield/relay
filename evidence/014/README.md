# RFC 014 · Document resolution and edits

Astra · 15 December 2026 · Phase 3 working tree

The [Markdown entry](../../src/markdown/index.ts) returns the original text, normalized Mermaid blocks, line maps, local diagnostics and resolved roots. Named roots have a versioned index. Figure IDs use the source revision, the starting offset of the root and the ordinal of each surviving view. This scope is document-local. A publishing host embedding multiple copies must issue distinct page prefixes. The revision is a deterministic scope key. Edits also require equality with the entire original Markdown.

## Checks

Node 24.21.0, TypeScript 5.9.3, markdown-it 14.1.0, unified 11.0.5 and remark-parse 11.0.0. The [browser check](browser.mjs) uses esbuild 0.25.5 and Playwright Core 1.63.0 with Chromium 153.0.8010.12. It exercises parsing without a visual viewport dependency.

```sh
npm ci
npm run build
node --test tests/source.test.mjs tests/markdown.test.mjs
node_modules/.bin/playwright-core install chromium
node evidence/014/browser.mjs | cmp - evidence/014/results.json
shasum -a 256 src/markdown/* tests/markdown.test.mjs | shasum -a 256
```

The source and Markdown tests passed 24 of 24. The final digest was `ab3a3730fcf26f584ac38be387741e6fad547a11935c60ddf567a86bf61be8fe`. The [results](results.json) retain SHA-256 digests of JSON inputs and outputs, original offsets, selection decisions, view paths and failure locations.

- Both hosts produced equivalent normalized records across the reference articles, same-name roots, a malformed child and nested quoted source. Each browser result matched Node. Connected roots passed the real payload index codec, including all-static Platform.
- The Shop failure removed Payments and Retries from the index, associated the descendant error with its failed parent and retained Orders. Strict mode returned the same diagnostics as a failed result. A renamed child boundary produced a warning while keeping its original identity.
- [Editor tests](../../tests/markdown.test.mjs) changed the final duplicate only, reproduced the RFC 005 token ranges, and compared all resulting text including CRLF, quote and list prefixes. Multiline replacement reparses the target and rejects an embedded closing fence. Partial surrogate pairs, synthetic indentation, stale edits and unprovable maps leave the source available for manual repair.
- In isolated copies, moving the diagnostic offset forward one UTF-16 unit broke both hosts’ locations. Moving the token offset broke both editing tests. Treating outside parts as local broke both inventories. The restored build passed all tests.

The [review cases](../../tests/review.test.mjs) also preserve literal HTML, skip unsupported unmarked Mermaid and distinguish a failed parent from a missing path. The [desktop prototype](../010/README.md#import-and-host-checks) reruns the grouping in VS Code. The browser comparison does not exercise live host extensions, sanitizer behavior, screen readers or editor cancellation. The host adapter consumes its own parser's tokens. A publishing integration that already owns a parsed tree still needs the remark transform in RFC 018. Reopen range handling if a new host normalizes source differently.
