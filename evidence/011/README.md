# RFC 011 · Graph and command parsing

Astra · 15 December 2026 · Phase 3 working tree

The [source entry](../../src/source/index.ts) parses one Mermaid fence body. It returns immutable graph data, positions in the original UTF-16 string, ordered commands and a compiled story. The graph scanner resolves references and repeated declarations. The story compiler checks transitions and phase timing. The renderer uses `toView` to remove editor positions and actions before serialization.

## Checks

With Node 24.21.0, TypeScript 5.9.3 and the root lockfile, run the following from the project root.

```sh
npm ci
npm run build
node --test tests/source.test.mjs
npm ci --prefix experiments/003
node evidence/011/oracles.mjs | cmp - evidence/011/comparison.json
shasum -a 256 src/source/* tests/source.test.mjs | shasum -a 256
```

The final command produced `d37a5688cfe551ce82f4933a4c4f214e4bf3313cc692ea2f83212192f06ea6da`. The separate oracle installation is needed only for the comparison. The browser compiler imports neither Mermaid nor a DOM shim.

- The [comparison](comparison.json) contains all 16 diagnostic snapshots and both keyword and punctuation matrices. Mermaid 11.16.1 and 12.4.1 agreed with Relay on the 15 supported reference graphs with and without the Relay commands. Comparison covered node IDs, labels, shapes, group membership, direction, ordered edges, weight, style and label. The adapters sort IDs for the oracle comparison. The public tests separately check author order and source spans.
- Each pin reproduced the 14 measured keyword rows, each with six spellings or positions. An accepted empty graph for `click --> n` would erase the link. The source entry reports `E_UNSUPPORTED` on the ID and suggests a free spelling. Compact connectors and unportable labels remain outside the supported subset. Quoting a rectangular node label retains `@`.
- The [tests](../../tests/source.test.mjs) also cover Unicode and byte limits, duplicate and stale references, argument ranges, direction preference, links with equal endpoints in reverse order, and neutral emphasis after reordering branches. The [browser comparison](../014/results.json) used the same public parser.
- In an isolated build, bypassing the second explicit declaration check failed the duplicate-range assertion and both platform repair cases. Restoring it returned the combined source and Markdown suite to green.

This checks graph interpretation. Author comprehension, layout fidelity and behavior in a packaged editor need separate evidence. Recheck both pins before widening the grammar.
