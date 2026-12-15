# RFC 018 · Static Markdown publication

15 December 2026 · Astra · [Static article](article.html) · [Build measurements](results.json) · [Agent diagnostic](invalid.json)

## Use the package

The [site example](site.mjs) is a complete unified consumer. Register `remarkRelay` after parsing and before any other code-fence transform. Leave the site's policy on author HTML unchanged. Load `relay-diagrams/figure.css` once per page. Use a distinct `instanceId` for each copy of the same article on one page.

```js
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import stringify from 'rehype-stringify'
import { remarkRelay } from 'relay-diagrams/publish'

const site = unified().use(remarkParse)
  .use(remarkRelay, { instanceId: 'receipts' })
  .use(remarkRehype).use(stringify)
const file = await site.process({ path: 'receipts.md', value: markdown })
const html = String(file)
const report = file.data.relay
```

The adapter converts only generated figure markup to syntax tree nodes. It replaces the selected code nodes by original UTF-16 offsets and emits a single section and validated index for a connected run. A missing target fails the build. The original prose, code, native sequence diagrams and unrelated HTML policy remain with the site. Keep SVG, data attributes and the inert JSON scripts if the site sanitizer supports enhancement. Stripping the scripts leaves ordered figures and explanations.

[prepareDocument](../../src/publish/prepare.ts) returns a Result with scoped root HTML, prepared scenes, original ranges and diagnostics. Its default mode preserves healthy siblings. Use `strict: true` to reject a failed article. The remark transform always uses strict mode. Both default to marker selection. Set `plainFlowcharts: true` to claim supported plain graphs. Unsupported unmarked syntax remains available to Mermaid with a warning.

The compiler processes one view at a time, descendants first. A failed destination is removed before measuring its parent. An AbortSignal stops additional work and prevents returning stale content. A solve already in progress can finish before cancellation is observed.

## Diagnostic contract

Import `validateDocument` from `relay-diagrams/validate` for structural and language validation without layout. The report describes the source revision, selection and independent findings. Rendering adds layout and serialization diagnostics. Version 1 defines three statuses.

| Status | Meaning |
| --- | --- |
| none | No selected diagrams. Show the opt-in hint. An unsupported unmarked graph can carry a warning. |
| valid | At least one diagram was selected, with no errors. |
| invalid | A selected diagram failed. Inspect diagnostics in document order. |

Unreadable inputs, invalid options, cancellation and hard budget failures return a failed Result. A strict build fails at the first error while preserving the collected report on the VFile. Pass an existing VFile when the caller needs its report after catching a failure.

Each finding has a stable code, severity, stage, document ID, revision, explanation and repair. The optional block number counts Mermaid fences from one. Original ranges are half-open UTF-16 offsets and one-based line and column. A related location can identify a prior declaration, failed parent or likely wrong closer. A known view carries its path. Node references and enum errors include supported values. The offending token is included for short safe identifiers. No raw causes are serialized in the report.

For example, [the invalid receipt story](invalid.json) has an unknown node at line 24, column 12. The caller can show the spelling and declared IDs, ask the author to choose a node and verify the changed text with the [revision-checked edit API](../../src/markdown/edit.ts). A spelling guess is never applied automatically.

## Reproduce

From the project root with Node 24.21.0 and npm 11.19.0, run the following.

```sh
npm ci
node_modules/.bin/playwright-core install chromium
npm run build
npm run check
node --test tests/source.test.mjs tests/markdown.test.mjs tests/publish.test.mjs
node evidence/018/consumer.mjs
shasum -a 256 src/publish/*.ts src/source/{arguments,selection}.mjs tests/publish.test.mjs | shasum -a 256
```

The source digest was `ae8b2577cba932a7f66e07194842900da81c64639e69f5f5961edebda6020de8`. All 35 checks passed, including 11 [publication tests](../../tests/publish.test.mjs). RFC 011's parser comparison and RFC 014's browser report remained byte-identical.

The [consumer](consumer.mjs) installed a fresh tarball and site dependencies outside the checkout. On an Apple M3 Max the package import took 74.91 ms. Building the mixed article took 89.78 ms on first use. Fifteen repeat builds produced identical HTML with p95 of 32.63 ms. No threshold depends on machine speed. Chromium with scripting disabled also read every connected title, transcript, index and prepared scene from a real remark article containing Shop, Platform and a second Shop.

In isolated Node processes, load hooks removed the source prefix from locations and bypassed both revision checks. Each mutation failed both hosts' tests. Other controls dropped closer details, orphan detection, healthy siblings, plain opt-in, distinct IDs, cancellation, theme validation and missing-target detection. All failed their respective checks. Removing the hooks restored the passing run.

The sample establishes local static consumption. Third-party sanitizer configurations, packaged editor behavior and independent author and agent repair sessions remain open for the [later host and release checks](../../Plans/03-motion/06e-validation.md).
