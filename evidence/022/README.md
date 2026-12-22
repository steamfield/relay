# RFC 022 · Playground and export

15 December 2026 · Astra · [Implementation](../../apps/web/playground/index.mjs) · [Contract](../../RFCs/022-playground.md) · [Browser tests](../../tests/playground.test.mjs)

## Try the editor

Open [Playground](http://localhost:4322/relay/#playground). Select Payments in [Shop](shop.png). Copy system includes all adjacent fences. Copy view keeps a child unchanged and warns that it needs its parents. Edit this view isolates the normalized fence body. Apply writes that body back to the draft using the original prefixes and line endings. In Read, Apply updates the document in memory. Download the revised Markdown to keep a separate copy.

Choose Foreman and select Resume. Change the label `site-commands` to `site-inbox` in the graph and in the resume step's caption. The [paused selection](resume.png) and [saved SVG](resume.svg) show the resumed worker. Continue playback and export again. The explicit selection still controls the saved outcome. Copy explanation includes both hops, the selected facts and the ordered transcript.

Change a state command to reference a missing worker. [Jump to the error](repair.png), inspect the token and copy JSON. The prior version remains inert. The editor offers a checked marker insertion where that alone repairs a missing marker. Other repairs remain manual. On a narrow screen, switch between [Source](mobile-source.png) and [Preview](mobile-preview.png).

## Verification

Run from the project root with Node 24.21.0 and the locked Playwright 1.63.0 Chromium build.

```sh
npm run build:web
node --test tests/playground.test.mjs
node evidence/022/walkthrough.mjs
node evidence/022/negative-control.mjs
shasum -a 256 apps/web/playground/* tests/playground.test.mjs | shasum -a 256
```

The editor and test source digest was `87b235fca3e24a58139a398c9e75a51f5ea88eecf11757d9fdd99d07235f3161`. [One local run](measurements.json) on an Apple M3 Max measured initial Shop load including worker and layout startup, then a warm Foreman edit including the 155 ms typing delay. Measurements include browser automation overhead and are illustrative. The [capture script](walkthrough.mjs) uses the deployed subpath, captures 1360 × 860 and 360 × 760 px views and records request paths for bundled examples only.

The [negative control](negative-control.mjs) builds a temporary copy with three defects. It drops the selected export step, enables stale exports and targets the first fence instead of the chosen one. The affected browser checks fail before the original source is restored. Separate red-to-green checks cover preserving unrelated existing errors, selecting the second identical nested system, announcing the actual layout after a resize and downloading unsupported bare syntax as fenced Markdown.

The shared reader owns cancellation, revision replacement, motion preferences and per-view checkpoints. Keep the editor revision and source bytes alongside a normalized fence. Recomputing the entire document from normalized text loses line endings. A path alone cannot disambiguate repeated systems. Reopen this contract if the reader changes view identity or its explicit step-selection event.

## Boundaries

These are internal rehearsals on desktop Chromium and a simulated phone. Physical touch, screen-reader testing, cross-browser clipboard restrictions, browser-controlled download cancellation, formal timing and the unaided author pilot remain open. The browser can report a download request and a synchronous failure. It cannot confirm that the destination was retained after a native save dialog. Drafts live only in this tab.
