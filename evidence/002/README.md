# Evidence 002: type and component geometry

RFC: [002 Measure type and component geometry](../../RFCs/002-type.md) · Research by Sonnet 5.5 with an ELK retest by Astra, pending visual review · Date: 2026-12-14 · Status: technical comparison complete for 009. Production type approval remains with 010

Experiment code: [experiments/002](../../experiments/002/README.md). Data: [data/](data/). Specimens: [specimen/](specimen/).

## Layout retest

We passed the measured text boxes to the [001 ELK adapter](../../experiments/001/src/engines/elk.mjs) and rescored all 24 combinations of six graphs, two faces and two width policies. The [results](data/layout-retest.json) include every input rectangle and collision. Dimensions below are intrinsic CSS pixels before the figure surrounds, at the system setting.

| Graph | Preferred boxes | Minimum boxes | Implication for 009 |
| --- | --- | --- | --- |
| Platform | 955 × 1241 | 955 × 1343 | The Notifier route still cuts the 133 px title. It also cuts the bundled 119 px title. Treat the heading as an obstacle during routing. |
| Orders | 277 × 1208 | 390 × 1166 | Narrower nodes change the arrangement. Keep the preferred result in the candidate set and inspect the long vertical path. |
| Payment client | 276 × 709 | 283 × 738 | Check actual rings, ports and boundary captions in a 288 px slot. |
| rr | 356 × 910 | 323 × 978 | At minimum width two crossing pairs meet at one point. Both runs still permit invalid shared Lock paths. |
| Foreman | 277 × 782 | 244 × 876 | Add the real mirrored rows before judging fit. |
| Billing | 328 × 1158 | 251 × 1346 | At preferred width the drawing consumes the entire 328 px slot. Test the board and controls together. |

Use a 1 px guard per line. The follow-up counts wrapped stack labels and reserves their full width at preferred size. The original box estimates below assume a single stack line. The retest uses the wide E6 rules at the root, one-per-row stacking elsewhere and top-to-bottom orientation for rr and Foreman. ELK still gets provisional edge labels and static ports. Heading widths change before the final slot search, after routing. There are no rendered controls, mirrored board rows, shape-specific outer bounds or browser ink checks here. The two-column estimates below describe text alone. Neither experiment certifies phone fit.

From the project root run `(cd experiments/001 && npm ci --ignore-scripts)`, then `cd experiments/002 && npm ci --ignore-scripts && npm run tables`. Run `node src/layout-retest.mjs | cmp - ../../evidence/002/data/layout-retest.json`. Injecting `DEFECT=missing-box` before the Node command failed on the missing platform rectangle. Two restored runs matched byte for byte. [Retest source](../../experiments/002/src/layout-retest.mjs).

## Revision and inputs

The project has no git history, so the revision is a set of digests. Story sources were read in place and never copied.

| Input | SHA-256 |
| --- | --- |
| `Scenarios.md` | `3913ddafbb100e47…` |
| `Examples/platform.md` | `3289f8c85aca4716…` |
| `Examples/shop.md` | `01727cd936cd6e39…` |
| `Examples/relay-walkthrough.md` | `baabd9621d7ef629…` |
| `experiments/002/package-lock.json` | `3d61aaded1422bcd…` |

Full digests, every font file hash, font name tables and package licenses are in [data/fingerprints.json](data/fingerprints.json). Machine and tool versions: [data/environment.txt](data/environment.txt).

Pinned tools: Node 24.21.0, Playwright 1.63.0 (global, Chromium 153.0.8010.12 and WebKit 26.6), fontkit 3.0.0, harfbuzzjs 1.6.4 (HarfBuzz 15.0.0), wawoff2 2.0.1, subset-font 2.10.0, `@fontsource/atkinson-hyperlegible-next` 5.3.1 (font version 2.001), `@fontsource/atkinson-hyperlegible-mono` 5.3.1, stand-ins `@fontsource/{arimo,roboto,noto-sans,dejavu-sans}` 5.3.1.

Device: one Apple-silicon Mac running macOS 27.2.1. Viewports were 800 by 600 CSS px at device pixel ratio 1 and 2. Firefox could not be run (see open checks).

Reproduce everything: `cd experiments/002 && PLAYWRIGHT_ROOT="$(npm root -g)" ./reproduce.sh`.

## Decision

**Start 009 with the system stack and conservative widths.** Compare Atkinson Hyperlegible Next alongside it at the same effective sizes. A missing bundled face moved text by up to 27.5 px, more than twice the 12 px padding. The system estimate needs no font request but reserves 16.3% more advance on average for the measured UI strings (23.9% at p95). Neither result guarantees coverage on an untested system.

The decision rule from the RFC was "smallest legal option that passes the text floor and permits deterministic layout". Stopping conditions, written down once the first Chromium probe showed what mattered and before the final runs: the pure estimate may undershoot a browser by at most 0.5 px on any string when the font is present (T1), every code point the table cannot answer must get an upper bound in both engines (T2), and the fallback envelope must never undershoot any system face tested (T3). They are enforced by `src/check.mjs`. The kerning hypothesis below was formed after that first probe, so it is exploratory in origin, then confirmed across all runs.

The bundled face wins on appearance, glyph distinctness (see below) and tightness. It should replace the default only if the design review in 009 rejects the system look and every delivery path (inline SVG, `<img>`, standalone file, VS Code webview, sanitizing hosts) is shown to carry the font. Without that guarantee its layout would need the envelope anyway, which removes its advantage and adds the bytes.

A proposal, to be confirmed in 009: both options share one rule set. The only differences are the metric table and whether `@font-face` data is emitted.

## Findings

### 1. Advance widths are exact when kerning is off

With `font-kerning: none` and `font-variant-ligatures: none`, the sum of per-code-point advances from a 3 KB table matches the browser to 0.015 px, which is the 1/64 px layout rounding step. This held for 290 covered strings in each of 16 runs: Chromium and WebKit, device pixel ratio 1 and 2, `text-rendering` auto and `geometricPrecision`, CSS `zoom: 2` and `3`, after the font swapped in, and in a standalone SVG document with the fonts embedded as base64. Mean absolute error in the Chromium run was 0.007 px. Widths scale linearly with size: the worst error from 12 to 24 px was 0.015 px. The table also matches HarfBuzz shaping to 1e-13 px on 210 strings, so a server can build it with HarfBuzz and get the engine the browsers use ([data/verify-shaper.txt](data/verify-shaper.txt)).

The safety margin calculated from this error is 0.25 px per measured line (0.015 px rounded up to a quarter pixel). Until Firefox is measured I would use 1 px, which is still under a tenth of the node padding.

### 2. Kerning cannot be made deterministic across engines

Chromium applies the font's pair kerning in SVG text. WebKit does not, with `font-kerning` set to `normal` or `none`. On `AVATAR Tov Wy To Ty` at 15 px semibold the two engines differ by 7.9 px (155.3 against 147.4). A kerned table overshoots WebKit by 7.9 px, and an unkerned table is up to 7.9 px too wide for Chromium when kerning is on. This was measured in SVG text only; WebKit HTML text was not tested. Setting `font-kerning: none` on all Relay text makes both engines agree. The table shrinks from 75 to 78 KB per weight (8 to 9 KB brotli) to 3.3 KB (0.8 KB brotli). The visual cost is looser capital pairs, about 5% on the all-caps worst case.

An earlier probe seemed to show Chromium disagreeing with HarfBuzz on `AV`. That was a harness bug (see finding 4), not an engine difference. The text above reflects the corrected runs.

### 3. Normalize to NFC when emitting

Raw decomposed text in WebKit gives each combining mark a non-zero advance: `Crème brûlée à la façon` in NFD is 167.30 px against 165.83 px composed (+1.47 px for five marks). Chromium agrees with the composed width. The estimator composes first, so the SVG writer must emit the same composed text it measured.

### 4. Subset faces load lazily and can leave holes

The fontsource files split Latin and Latin Extended by `unicode-range`. `document.fonts.load(font)` with no text only fetches the face that covers a space, so Latin Extended glyphs (`Ł`, `Ž`, `Ş`) were measured in the fallback font until a second request finished. Pass the text, or ship one face per weight with no `unicode-range`. The Latin Extended file also declares U+0100 to U+02BA but is missing 347 code points inside that range, so those fall back to a system glyph.

### 5. A missing font breaks the guarantee

When the bundled font is absent (request aborted, delayed past first measurement, or an SVG with no embedded font) the candidate estimate is wrong by +27.5 and -18.3 px in Chromium and by +27.5 and -8.5 px in WebKit. 217 of 254 strings are off by more than 0.5 px. WebKit in a standalone SVG at ratio 2 lands on a different fallback again (+20.8 to -35.9 px), so no single estimate describes "the fallback" and the layout cannot be repaired after the fact. Before and after swap results are in [data/summary.json](data/summary.json) (`runs`, `phase: before`).

Scaling a local fallback with `size-adjust` so it never overflows would shrink text 27% to 36% (system stack 35.7%, Arial 33.2%, Roboto 27.6%, Helvetica Neue 26.8%). Thirteen px text would render between 8.4 and 9.5 px, under the 12 px floor, so this mitigation is rejected.

### 6. The envelope for the system stack

For each code point in Basic Latin, Latin-1 and general punctuation, take the widest advance over the stand-in faces (Arimo for Arial, Helvetica and Liberation, Roboto, Noto Sans, DejaVu Sans) and over the real system faces measured in the browsers at 12 to 16 px (San Francisco through `system-ui`, Helvetica Neue, Arial). Monospace identifiers use 0.62 em. Across 16 fallback runs, the largest measured overshoot was 0.015 px, inside the 0.02 px test tolerance.

Cost against the bundled face: +16.3% mean width, +23.9% at the 95th percentile, +56% at worst. Against what this Mac's `system-ui` actually draws: +10.4% mean, +39% at worst.

Three things the first envelope got wrong, each caught by T3 and fixed:

San Francisco has optical sizes, so widths measured at 100 px do not transfer to 13 px. `_` was 0.598 em at 15 px and 0.556 em in the stand-ins. Sample at the used sizes.

Rare Latin Extended glyphs differ between faces (`ď` is 9.06 px in San Francisco at 13 px against 8.3 px in the stand-ins). The envelope therefore stops at Latin-1 and general punctuation, and anything beyond is treated as unmapped.

A tighter envelope without DejaVu saves 8% but overshoots by 6.8 px on San Francisco tabular digits and by 40 px under DejaVu, so it is rejected.

### 7. Unmapped code points

`measure` returns the number of code points it could not answer. It estimates them at 1 em (unmapped and CJK or Hangul), 1.5 em (pictographs) and 0.1 em (unmapped combining marks). In both engines all 11 flagged stress strings came out at or above the browser width (within 0.02 px). Actual widths: CJK 1.0 em in Chromium and about 0.95 em in WebKit, Hangul 0.87 em, emoji 1.27 to 1.4 em, Gothic 0.59 em to 0.62 em. Arabic is not supported (no shaping, no right-to-left layout) and is over-estimated by 1.9 to 2.6 times. Treat flagged lines as upper bounds and widen the box instead of trusting them.

### 8. Ink overhangs, numerals and rows

Across the 30 glyphs with a negative side bearing, the largest overhang beyond the advance box is 0.99 px on the left (`j`, 15 px semibold) and 0.93 px on the right (`q`). The table's glyph bounds equal canvas ink bounds exactly (Chromium only). The 12 px node padding and 5 px focus clearance absorb this, so overhang never sets box width.

With `tabular-nums`, `0123456789`, `1111111111` and `8888888888` are the same width in both engines (82.172 px Chromium, 82.160 px WebKit), against 52.9 to 74.1 px proportional, so a right-aligned column stays aligned. Table digits need a separate set of tabular advances and a separate kerning table when kerning is on. The six mirrored summary rows (I read this as board rows repeating worker name, status and detail) align on fixed columns. Their widest name is 106.0 px (`site-commands`), status 48.1 px, detail 98.2 px, all in [data/summary.json](data/summary.json) under `rows`.

The Atkinson Mono specimen shows a slashed zero and distinct `I`, `l`, `1` (`0O0O1lI1lI|!i`). I did not measure how distinct the system sans is for those characters; this favors the bundled face and is a visual judgement only.

### 9. Maximum node boxes

84 node records from 13 diagrams, with the longest of every state word, detail, lock line (`Locked by …` for hosts, `Held by …` elsewhere, plus `Free`), subtitle, stack count and ports (16 px pitch). Per node: minimum width with no word broken, preferred width (name and subtitle on one line, details at most two lines, capped at 220 px) and reserved height, for both options, in [data/nodes.csv](data/nodes.csv). No word is broken at the preferred width in either option, and ports never set a width (largest need 80 px for four ports). Largest minimum widths, bundled / envelope: `site-commands` 155 / 153 px, `site-console` 147 / 145, `order.events` 147 / 145, `Warehouse` 125 / 143. The tallest reserved box is `Archive` at 150 px, from a status row, a detail line and a `Held by PDF worker` line.

Identifiers that cannot fit are the real exception to "widen or stack before breaking". At 13 px the mono advance is 8.216 px, so a 328 px column holds 37 characters of an identifier and a 288 px column holds 32. `order.events.v2.dead-letter-queue` needs 295 px and `idempotency-key-reconciliation-worker-eu-west-1` needs 410 px, so the second one must break (at punctuation first, then at a grapheme) or live in the scroll region DESIGN already allows.

### 10. Phone interiors for the layout rerun

Minimum widths in CSS px at which no word breaks, including 5 px of focus clearance on both sides. Two-column figures put the two widest nodes side by side as an upper bound, with gaps of 16, 24 and 32 px. Bundled / envelope.

| Interior | Single column | Single plus 24 px side channel | Two columns, minimum | Two columns, preferred |
| --- | --- | --- | --- | --- |
| Orders (6 inside, 4 outside) | 133 / 131 | 157 / 155 | 248, 256, 264 / 257, 265, 273 | 291, 299 / 336, 344 |
| Payment client (4 inside, 2 outside) | 126 / 145 | 150 / 169 | 234, 242, 250 / 269, 277, 285 | 325, 333 / 369, 377 |

Figures available with an assumed 16 px page gutter: 328 px at a 360 px viewport and 288 px at 320 px. Both interiors fit in two columns at 320 px with every word intact under either option. The tightest case is Payment client on the envelope at a 32 px gap: 285 of 288 px. At preferred widths only the bundled face fits 328 px (Payment client at a 16 px gap leaves 3 px). On the envelope, names and subtitles must wrap to more lines, so the rerun should expect taller boxes. The [article measurement](../phone/README.md) confirms this gutter for that host. At 200% zoom the CSS width of the figure halves, but type stays at its CSS size, so the same minimums apply to the smaller column.

### 11. Payload and license

| Item | Bytes |
| --- | --- |
| Bundled woff2, Latin, weights 400, 500, 600 | 37,388 (12,096 + 12,620 + 12,672) |
| Plus Atkinson Mono 400, Latin | 47,444 |
| Plus Latin Extended for all four | 76,440 |
| Subset to the characters in the specimen, four faces | 25,512 (34,024 as base64) |
| Subset to Basic Latin and Latin-1, four faces | 39,252 (52,340 as base64) |
| Advance-only table, per weight | 3,363 (0.83 KB brotli) |
| Same table with kerning | 75,443 to 77,560 (8.2 to 8.9 KB brotli) |
| Envelope option | 0 font bytes; three tables of about 2 KB each |

The mono face has two advances (0.632 em and 0 for marks), so it needs no table. As SVG files the embedded specimen is 79.7 KB (four subset faces, as base64) and the envelope specimen is 42.1 KB.

License: the Atkinson Hyperlegible Next and Mono files are under the SIL Open Font License 1.1, with copyright "The Atkinson Hyperlegible Next Project Authors". The package license header declares no Reserved Font Name, so subsetting and embedding do not force a rename. Each redistributed copy should carry the copyright line and license text; the specimen carries the notice as an SVG comment. Whether an SVG exported with embedded font data counts as redistributing the font software (rather than a document made with it) needs a person to decide, and I did not give legal advice. Seravek, the mock typeface, is proprietary, ships as a system font on this Mac and was treated as a visual reference only, as the RFC says. The stand-in faces were used for measurement only and their licenses were not reviewed because nothing from them ships.

## Specimens

[specimen/candidate-embedded.svg](specimen/candidate-embedded.svg) draws, at fixed 188 px plate width and from the estimator alone: a reversed gateway plate, an amber waiting plate, a host plate with a lock line, a queue with a long name, a worker plate, a stack count, the six-row board, tabular and proportional numerals, and 28 stress strings in fixed 168 px boxes (long identifiers, accents in NFC, NFD and Latin Extended, stacked and struck combining marks, CJK, Hangul, Gothic, emoji, private-use, Arabic). A red tick marks the estimated end of each line. In the embedded render the ticks sit on the text ends. [candidate-fontless.svg](specimen/candidate-fontless.svg) is the same layout with the font data removed: lines overrun their ticks and boxes. [fallback-envelope.svg](specimen/fallback-envelope.svg) uses envelope widths with no font data: ticks sit past the text ends, never before them. PNG renders: `*-chromium.png`, `*-chromium-2x.png` (ratio 2) and `*-webkit.png`.

## Negative control and restored run

[data/negative-control.txt](data/negative-control.txt) holds the transcript from `reproduce.sh`. `DEFECT=wrong-weight` (estimator uses the 400 table for every weight) fails T1 at 26.9 px and exits 1. `DEFECT=kern-on` (estimator kerns while Relay text renders unkerned) fails T1 at 7.9 px on `AVATAR Tov Wy To Ty` and exits 1. The restored run passes T1 (0.015 px against a 0.5 px budget), T2 and T3 and exits 0.

## Proposed measurement interface

Pure functions, no DOM, no timers, no font loading, plain data in and out. The same code runs on the server and in a browser pane.

```ts
type Role = 'caption' | 'name' | 'heading' | 'status' | 'detail' | 'route' | 'subtitle' | 'id' | 'num';
interface TextSpec { size: number; weight: 400 | 500 | 600; family: 'ui' | 'mono'; tabular?: boolean }

interface MetricsTable {            // one per weight; data only, JSON, versioned
  id: string; digest: string;       // recorded in the prepared scene so 015 can reject a mismatch
  upem: number;
  adv: Record<number, number>;      // code point -> advance in font units, NFC code points only
  tnum?: Record<number, number>;    // tabular digits
  unmapped: { unknown: number; wide: number; pictograph: number; mark: number }; // em fractions: 1, 1, 1.5, 0.1
}

interface Measured { advance: number; approx: number; graphemes: number }  // approx 0 means exact

measure(table: MetricsTable, text: string, spec: TextSpec): Measured
wrapLines(table: MetricsTable, text: string, spec: TextSpec, maxWidth: number, opts: { margin: number }):
  { lines: string[]; widest: number; brokeIdentifier: boolean; approx: boolean }
nodeBox(spec: NodeSpec, width: number, measure: (t: string, r: Role) => number): { w: number; h: number; minWidth: number }
```

Rules that go with it. Normalize to NFC before measuring and emit the same string. Set `font-kerning: none; font-variant-ligatures: none; white-space: pre` and explicit size, weight and family on every text element, since hosts can inherit letter spacing. Never apply kerning. Add a per-line margin (0.25 px measured; 1 px until Firefox is run). Treat `approx > 0` as a request for conservative sizing and an actual ink check. The observed bounds cover only the sample corpus. Pick the table by option: the bundled face's per-weight tables, or the envelope tables. Measure maximum node width once across all states. The reference implementation is `measure` in `experiments/002/src/metrics.mjs` (about 40 lines) and `box.mjs`; the envelope construction is in `analyze.mjs`.

## What this changes downstream

| Consumer | Needed change |
| --- | --- |
| 009 integrated proof | Use the pure `measure`, the envelope tables, the 0.25 to 1 px margin and the node rules above in place of mock widths. Replace the wording assumptions listed below with real parser output. |
| 001 layout rerun | Use the phone minimums in finding 10 and the per-node widths and heights in `nodes.csv` as the input boxes. Expect taller boxes on the envelope. |
| 013 geometry, 016 rendering | Own the SVG writer rules (NFC, kerning off, explicit properties). 013 consumes `nodeBox`. |
| 015 payload | Carry the table digest and the option (`bundled` or `system`) in the scene so a mismatch is a diagnostic, not a silent shift. |
| DESIGN | Type scale tokens (13 to 16 px, weights 400 to 600) are unchanged and measured. The "compare a locally bundled face with a system stack" line is answered above. No token adjustment recommended. |

## Substituted inputs and assumptions

Replace each with real output in 009 or 010.

Hand-entered: the wording for ownership lines (`Locked by X` for hosts, `Held by X` otherwise, plus `Free`), `Idle` added to every node that has state commands, stack counts `6 parts inside` and `4 parts inside` copied from the mock, which nodes are inside and outside each phone interior (read from the mock), the preferred-width rule and its 220 px cap, 5 px focus clearance (2 px outline plus 3 px offset), the 16 px page gutter, the reading of "six mirrored rows", subtitles at 13 px regular. Node roles come from `%%@kind` lines; edges for port counts come from the flowchart text.

## Known limitations

Only Chromium and WebKit on one macOS machine. The system faces measured directly are San Francisco, Helvetica Neue and Arial. Linux, Android and Windows faces were represented by metric-compatible stand-ins loaded as web fonts, not by the fonts those systems actually select. Zoom was emulated with device pixel ratio 2 and CSS `zoom` 2 and 3, not browser UI zoom. Ink bounds came from Chromium canvas only. Widths are for horizontal Latin text. Fonts came from the static per-weight files fontsource ships (the file name table calls the Mono 400 file "ExtraLight Regular"; widths and hashes were checked, so I treat it as a naming quirk).

## Open checks

- Firefox. A follow-up using the matching Playwright revision 1543 failed to launch with “Could not find profile folder.” No Firefox numbers are included. Repeat with a working profile, checking the frozen Chromium/WebKit envelope before adding any new samples. The collector now rejects incomplete runs.
- Real Windows, Linux and Android system fonts (Segoe UI in particular), including GDI-style integer advances where subpixel positioning is off.
- True browser zoom and mobile text-size inflation (`-webkit-text-size-adjust`).
- Delivery paths: fonts inside `<img>` SVG, sanitizers that strip `<style>` or data URIs, the VS Code webview and print.
- Real network font loading and `font-display` (all font failures here were forced with aborted or delayed routes).
- A variable-font build as a single file, instead of three static weights.
- Host CSS that sets `letter-spacing`, `word-spacing` or `font-synthesis` on inherited SVG text.
- Legal read of embedding the OFL font in exported SVG.
- Visual distinctness of `I`, `l`, `1`, `0`, `O` in the system sans.

## Conditions for reopening

Reopen if Firefox or a Windows run shows envelope overshoot or an engine that ignores `font-kerning: none`; if a host strips the font and the design review insists on the bundled face; if tokens change size or weight; or if 009 shows the envelope's wider boxes break the phone fit in ways the minimums above did not predict.

## Data index

[summary.json](data/summary.json) (all runs, margin, envelope, boxes, phone widths), [per-string-advances.csv](data/per-string-advances.csv) (estimate and every browser run for all 301 strings), [nodes.csv](data/nodes.csv), [payload.json](data/payload.json), [fingerprints.json](data/fingerprints.json), [browser-raw.json.gz](data/browser-raw.json.gz) (raw measurements for re-analysis), [negative-control.txt](data/negative-control.txt), [verify-shaper.txt](data/verify-shaper.txt), [environment.txt](data/environment.txt).
