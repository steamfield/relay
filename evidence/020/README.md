# Phase 5 · Reader, web app and VS Code

15 December 2026 · Local QA · [Playground](http://localhost:4322/relay/#playground) · [Read](http://localhost:4322/relay/#read) · [Precompiled example](http://localhost:4322/relay/embed.html) · [Desktop VSIX](../023/relay-diagrams-0.1.0.vsix)

Use Node 24 or newer. Run `npm ci` once from the repository root and `npm start` to build and serve the web app on port 4322. The [Phase 4 preview](../017/README.md) is available separately on port 4321 with `npm run start:interactive`. The app keeps drafts in memory. Download a copy before closing a tab.

## QA walkthrough

1. In [Playground](../022/README.md), choose **Paid**. Open Payments directly on the map, enter Retries and go Back twice. Copy system keeps the connected Markdown together. Edit this view isolates the current fence. The starter contains Shop's diagrams. Select Shop under Examples to include the surrounding article.
2. Select **Foreman** and then **Resume**. Change the label `site-commands` to `site-inbox`, both in the graph and in the resume step's caption. Captions are authored prose, so renaming only the graph label leaves the old name in the caption and SVG title. The editor should pause on Resume after the edit. Continue playback and download the SVG. The named outcome still determines the export. Change a send destination to an unknown identifier and check the source jump, JSON report and disabled export. Repair the reference.
3. In [Read](../021/README.md), try the receipt article, open **Contents** and find the delayed delivery. Inspect Source, choose **Edit diagram**, rename Mailer, Apply and download the revised file. Try dropping [Platform](../../Examples/platform.md) into Read and opening Orders. The original file should stay untouched.
4. In the [embedded example](http://localhost:4322/relay/embed.html) open the same Shop views. With JavaScript disabled the ordered diagrams and their explanations remain readable.
5. In VS Code desktop, choose **Extensions: Install from VSIX…** and select the [local build](../023/relay-diagrams-0.1.0.vsix). Open [the mixed document](../../Examples/relay-walkthrough.md) and run **Relay: Open Side Preview**. Change a destination without saving and inspect Problems. The [extension notes](../023/README.md) explain editor versus panel export.

## Embed in a browser

The [reader entry](../../src/reader/index.ts) works in a bundler with ESM and CSS imports. The optional worker factory in this example expects the [static build](../../scripts/web/build.mjs) to bundle `relay-diagrams/reader-worker` next to the caller as `worker.js`. Without it the same rendering runs in the caller. Supply a unique instance ID for each mount, or let the reader allocate one.

```js
import 'relay-diagrams/figure.css'
import 'relay-diagrams/interactive.css'
import 'relay-diagrams/reader.css'
import { mountReader } from 'relay-diagrams/reader'

const session = mountReader(document.querySelector('main'), {
  instanceId: 'manual',
  worker: () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }),
})
if (session.ok) {
  const reader = session.value
  const loaded = await reader.update(markdown, { documentId: 'receipt-manual' })
  if (loaded.ok) showReport(loaded.value.report)
  else showErrors(loaded.diagnostics)
  // Call reader.destroy() when removing this host.
} else showErrors(session.diagnostics)
```

For generated pages, call `await renderMarkdown(markdown, {instanceId})` from the reader entry. On success insert only `value.html` into the trusted host template. Source maps and editor records stay on the build side. On the page load both figure styles, reader styles and [mountArticle](../../scripts/web/embed.mjs) from `relay-diagrams/bootstrap`. This enhancement path loads no layout or Markdown runtime. A site with its own Markdown policy can use [remarkRelay](../018/README.md) and the same bootstrap on its generated figures.

## Editing contract

- Keep one session per host. Use the same document ID for edits and a distinct ID on replacement. A fresh update supersedes outstanding work. Call `cancelPending()` when typing starts ahead of a debounce. The worker is dedicated to one session. It handles one operation at a time. Starting a newer job cancels the previous job and checks generation again on completion.
- The returned article includes the original document, revision, indexed blocks, prepared roots and diagnostics. Source ranges use half-open UTF-16 offsets. A malformed diagram produces a successful article with an invalid report and visible errors. A failed open keeps the prior article. A stale preview is inert and restricted to a known edited fence. Invalid or outdated output cannot be exported by the web host.
- On a first render the reader dispatches `relay-progress` after each figure is ready to use. `reader.article()` stays undefined until the whole article is complete. Players started early carry into the finished article. Changing only the theme keeps visit history, view positions and selected steps.
- `reader.current(index)` returns the visible view in a root. Omit the index for the last active root. Reader events named `relay-change` signal explicit step choices and navigation. A step is an export choice independent of elapsed time. For targeted edits pass the original zero-based `blockIndex` on update to distinguish repeated paths. The host verifies the original document ID, revision, block range and surrounding bytes again at Apply.
- Supported plain flowcharts are enabled by default. Set `plainFlowcharts: false` for marker-only selection. The reader escapes raw HTML, renders images as alt text and leaves relative filesystem destinations inert. It retains ordinary Markdown headings, tables, lists, quotes, code and external HTTP(S) links. An external link opens only on reader activation.

## Evidence

[Reader tests](../../tests/reader.test.mjs) compare Node and browser article HTML, exercise independent copies, broken branches and stale completions, and verify precompiled requests. Separate browser tests cover [Read](../../tests/read.test.mjs), [Playground](../../tests/playground.test.mjs) and [desktop command behavior](../../tests/vscode.test.mjs). Local working and clean-copy verification passed 224 tests before the [first QA report](qa/README.md). The working tree passes 236 with its fixes, package import checks and the isolated npm consumer. An isolated build with the operation guards and stale preview removed failed both relevant reader tests. Restoring the built source passed both.

The [import report](imports.json) measures the complete bundle of each standalone entry. Bootstrap is 23,533 bytes gzip. The app splits authoring assets and loads the layout engine lazily. The prose-only and over-limit checks recorded no layout fetch. A worker handling the same article a second time still accepts edits after ELK initialization.

The [boundary run](measure.json) mounted 50 simple two-node graphs padded to exactly 32 KiB each in a 2 MiB article. Chromium and WebKit completed the mounted article in approximately 1.3 seconds each on this machine. First Shop updates took about 270 and 240 ms. A subsequent edit took about 90 and 80 ms. Replacing the document mid-update took about 45 ms in Chromium and 900 ms in WebKit. These are single local observations. They exclude user typing delay and do not model 50 complex layouts. A replacement during the large update cancelled the obsolete request and left only the replacement visible.

```sh
npm ci
node_modules/.bin/playwright-core install chromium webkit
npm run verify
node evidence/020/measure.mjs
node scripts/bundles.mjs --record
node apps/vscode/build.mjs
```

## Fixes after the first QA report

22 December 2026. The [report](qa/README.md) withheld sign-off on the build at `820144a`. Each fix has a regression test that failed with the fix removed.

| Finding | Change |
| --- | --- |
| An edit typed while a file was opening was discarded | Typing in the editor stops the pending open, keeps the edit and says so. |
| Theme changes lost Back history and parent export selection | The rebuilt explorer continues from the previous history, checkpoints and selected steps. |
| A failed drop was reported above the viewport | The message stays at the top of the visible page. |
| Figures appeared only when all had compiled | Read shows a new document with its first figure. Visible figures compile first. If rendering then fails, the previous article returns. |
| Renaming one label left the caption unchanged | Authored prose is preserved. The walkthrough names both places. The doubled full stop in copied descriptions is gone. |
| Subscribers broke at its last letter | A narrow column widens for a whole word when its rank has room. Two compact layouts changed, Podcast and [transfer](../013/matrix.json). |

The [recheck](qa/recheck/README.md) of `0b25ccf` signed off with conditions. Its four findings are also fixed with regression tests. A theme change during a scoped edit keeps the visible sibling view. A scrubbed cursor stays put, separate from the export step. Navigation scrolls clear of a visible notice. A first document that fails leaves no filename. These last fixes had no independent recheck.

## Remaining checks

Layout processes one root at a time. A new article fills in as each figure finishes and compiles the placeholders in the viewport first. An edit to an open article, or a new Playground draft, still keeps the previous figures until the whole update is ready. Firefox, assistive technology, physical devices, native file dialogs, additional editor platforms, external sanitizer policies and human repair sessions still require evidence. The extension is unsigned and the static site is local. [Candidate assembly](../../RFCs/024-candidate.md), independent quality checks and the participant pilot follow owner QA.
