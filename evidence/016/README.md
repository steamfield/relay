# Phase 3 · Static library QA

15 December 2026 · Astra · [Tracker](../../README.md#foundation-and-static-output) · [Build and import report](../010/README.md)

For the historical Phase 3 gallery, stop the interactive preview on port 4321 first. Run `npm run start:static` from the project root after the [first install](../010/README.md#build-and-verify). Open the [gallery](http://localhost:4321/). These are compiled documents. The step links select settled SVGs, and Article shows the selected poster and full transcript with JavaScript disabled. For camera transitions and playback use the [Phase 4 preview](../017/README.md).

## Five-minute review

1. Open [Foreman held](http://localhost:4321/?case=foreman&step=held). Find the waiting worktree, its question and the two peers still working. Switch to Resume and check both deliveries. Choose Dark mode and Save SVG. Open the saved file offline.
2. Open [rr as an article](http://localhost:4321/?case=rr&article=1). Narrow the window to 360 px. Check whether you can identify the location, holder and waiting callers before scrolling. Read the ordered text. In [Next](http://localhost:4321/?case=rr&step=next), trace the refusal and the successful probe separately.
3. Open [Orders in compact dark mode](http://localhost:4321/?case=platform-orders&layout=compact&theme=dark). Use the view links to compare the parent, Orders and Payment client. The large platform root scrolls within its region on narrow screens.
4. Open [Podcast](http://localhost:4321/?case=podcast) and expand Source. This new flowchart has no story commands. Compare [plain billing](http://localhost:4321/?case=plain-billing) with [billing](http://localhost:4321/?case=billing). Check whether you can follow the branches without a highlight.

## Public API example

After building, run this from the repository root. Use a unique instance ID per figure. A bundler can import `relay-diagrams/figure.css` once for the host page. Standalone SVG needs no external stylesheet.

```sh
node --input-type=module <<'JS'
import {compile,renderSvg,renderFigure} from 'relay-diagrams'
const get = result => {
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics))
  return result.value
}
const diagram = get(await compile('flowchart LR\n  a[Recorder] --> b[Editor] --> c[Feed]'))
const svg = get(renderSvg(diagram, { layout: 'compact', theme: 'dark' }))
const html = get(renderFigure(diagram, { instanceId: 'episode' }))
console.log(svg.slice(0, 80), html.slice(0, 80))
JS
```

For full Markdown, use [compileDocument](../../src/markdown/index.ts), inspect document diagnostics and pass each surviving resolved view to [prepare](../../src/core/prepare.ts). For stories, pass a step ID to `renderSvg` to export that outcome. The [gallery server](../../scripts/preview.mjs) demonstrates both calls. In authoring hosts show the diagnostic and repair at the source. The [validation plan](../../Plans/03-motion/06e-validation.md) specifies the future agent format and cross-host recovery.

## Static review record

The engineering review below covers generated examples. Formal designer and engineer ratings against the [reference floor](../../Quality-bar.md#reference-floor) remain open for each width. Record below, meets or exceeds separately. A lower mobile score still blocks acceptance.

| Dimension | Engineering observation | 1120 px | 360 px |
| --- | --- | --- | --- |
| Information and type | Foreman distinguishes the held row, working peers and opposing messages. Verify the question is easy to find on the phone. | [Foreman](foreman-1120.png) | [Foreman](foreman-360.png) |
| Compact and accessible use | rr puts a short account above the map and the full sequence after it. Check whether readers can name the waiters without studying the routes. | [Article](article-1120.png) | [Article](article-360.png) |
| Composition | rr still has five wide and three narrow crossings. Billing takes substantial vertical space at phone width. | [rr](rr-1120.png) · [Billing](billing-1120.png) | [rr](rr-360.png) · [Billing](billing-360.png) |
| Plain diagrams | The new graph retains both branches and edge labels. Check the smaller gain on simple chains versus the existing alternatives. | [Podcast](podcast-1120.png) · [Checkout](plain-checkout-1120.png) | [Podcast](podcast-360.png) · [Checkout](plain-checkout-360.png) |
| Nested views | Interiors recompose separately. The platform root retains intrinsic width in an overflow region. A 288 px slot may also need local scrolling. | [Platform](platform-1120.png) · [Orders](platform-orders-1120.png) | [Platform](platform-360.png) · [Orders](platform-orders-360.png) |

Motion, reader control and live focus navigation remain with Phase 4. Physical devices, actual browser zoom, cross-platform fonts, assistive technology and participant comprehension are outstanding.

## Reproduce

- Run `npm run verify`. The [browser tests](../../tests/browser.test.mjs) compare Node and Chromium geometry and SVGs, both themes and layouts, every named outcome, duplicate figures, print media, offline images and removed styles. The [bounds checks](../013/README.md) examined 160 exports each in Chromium and WebKit.
- With the server running, run `node evidence/016/gallery.mjs`. Chromium with JavaScript off saved 20 stills and two article captures. The selected rr download matched the library SVG byte for byte.
- Run `node evidence/016/measure.mjs` for [raw timings](times.json). Each graph starts in a new process. These local measurements use Node 24.21.0 on Apple M3 Max, with 30 warm samples per graph. Import time is separate from first compile. They exclude network, browser paint and interaction.
- The digest from `shasum -a 256 src/core/* src/render/* | shasum -a 256` was `483a72764fefe9b1f9b25e76a35948bb8247d9da7382282477acbd011e4931c5`.

| Graph | Import ms | First compile ms | Warm compile p95 ms | SVG export p95 ms |
| --- | ---: | ---: | ---: | ---: |
| rr | 53.58 | 52.58 | 10.24 | 0.78 |
| Foreman | 52.85 | 44.86 | 7.76 | 0.51 |
| Billing | 53.45 | 52.53 | 10.22 | 0.73 |
| Checkout | 53.45 | 47.24 | 10.66 | 0.27 |
| Platform | 56.65 | 210.08 | 123.18 | 0.84 |

Removing the first node, disabling the wide layout rule and dropping the blocked mark each failed a targeted check. The [ten review regressions](../../tests/review.test.mjs) also failed before their fixes. They cover literal Markdown, fallback, nested ownership and counts, final narration, asset IDs, option accessors and visible message routing. All passed after restoration.
