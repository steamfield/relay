# RFC 013 · Measured layout

Astra · 15 December 2026 · Node 24.21.0, TypeScript 5.9.3, elkjs 0.12.2 and playwright-core 1.63.0 on macOS. The digest from `shasum -a 256 src/layout/* | shasum -a 256` was `119c47e3264897de555950cbab3d0dd1cd62fd34756e5e753ff40132126b8ff8`.

## Reproduce

From the repository root, install the locked dependencies and run the following. The two evidence scripts write local JSON reports.

```sh
npm ci
npm run build
node --test tests/layout.test.mjs
node evidence/013/matrix.mjs
npm exec -- playwright-core install chromium webkit
node evidence/013/bounds.mjs --webkit
```

## Decisions

- [The layout entry](../../src/layout/index.ts) accepts a resolved view and an integer slot between 288 and 1120 CSS pixels. It returns immutable geometry or an `E_LAYOUT` diagnostic. The compiler supplies the source locations. Unexpected engine errors retain the cause.
- Keep [ELK Layered](../../src/layout/engine.mjs) and the [system text envelope](../002/README.md#layout-retest). The runtime includes the 400 and 600 advance maps from the [measurement file](../002/data/summary.json), both with 1,000 units per em. The cache is local to one view and metric profile. Names, details, rows and owner labels wrap by grapheme. Measure once across every step.
- Try up to three regular placements or five for dense static roots. Reserve a clear heading interval before accepting an arrangement. At narrow widths, stack when the graph structure requires it. An edge entering a stacked group goes around its heading. A large fan-out grows the source to give every connection space. Overflow uses the smallest valid intrinsic arrangement when stacking cannot fit.
- Reserve a separate route for **every** edge. This also protects reverse, held, blocked and reused paths. The [clearance pass](../../src/layout/clearance.ts) checks 8 px to unrelated parts and headings, terminal length, shared segments and label separation after fitting the diamond ports. Route distances accumulate along the orthogonal polyline. A future player measuring the rounded SVG should map progress to the actual rendered length.

## Results

The [53 package tests](../../tests/layout.test.mjs) passed. The [geometry comparison](matrix.json) records 96 deterministic results across four article slots, each built twice. 91 of the 92 existing cases match the [integrated proof](../009/matrix.json) after excluding the new distance and message arrays from the geometry comparison. The 288 px transfer layout changed on 22 December 2026, when narrow columns began widening to keep a whole word on one line. The [message tests](../../tests/review.test.mjs) check both directions of a shared route and keep labels within the viewport. Crowded routes can use an outside label lane. The spike's rectangle-only terminal warning on Billing is checked against the actual diamond outline. No route was lost, detached, placed through a node or placed through a heading. None of these layouts needed more than three solves.

The extra 24-node, 40-link graph has a chain and 17 return links. Its wide and phone arrangements respectively cost 8,953 and 8,926 JSON bytes, 1,562 and 1,531 gzip bytes, and 11,807 and 11,735 bytes from V8 serialization. The last measurement describes a binary copy. It does not establish peak heap use or an upper bound on arbitrary graphs.

The [Chromium](bounds-chromium.json) and [WebKit](bounds-webkit.json) checks opened 160 standalone SVG documents each. They cover the poster and every named outcome, with plain examples and nested views. Each exported label fit its component or group, no two text boxes overlapped beyond 1 px and effective type stayed at or above 12 px. The exports used the default 1088 and 328 px layouts and two additional direct solves at 688 and 288 px. Viewports were 1120, 720, 360 and 320 px. Page-level figure behavior belongs to [016](../../RFCs/016-render.md).

## Defect controls and remaining checks

Before the fixes, the phone entrance into a group intersected the heading and the eight-way branch failed with crowded ports. Both regressions pass now. In a separate copy, reducing the stacked lane offsets to 2 px plus 2 px per lane failed ten tests, starting with rr at 328 px. Moving decorated titles from the 25 px baseline to 2 px made Chromium report 132 clipped cases. Restoring both files passed all 53 tests and both browser runs.

The platform root keeps a 682 px scrollable drawing at phone widths. Its plain counterpart uses 675 px. Reversing the source, adding a worker or translating labels also requires scrolling at 688 px. The rr reference retains five wide and three narrow crossings. Revisit the routing policy if readers cannot trace the paths. These checks do not establish comprehension, physical-device fit, unavailable-font behavior, Windows or Android metrics, exact glyph outlines, production focus navigation or peak memory. Keep acceptance open pending the project’s remaining design and host checks.
