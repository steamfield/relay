# Experiment 002: type and component geometry

Research spike for [RFC 002](../../RFCs/002-type.md). Results and decision: [evidence/002/README.md](../../evidence/002/README.md).

Everything here is disposable prototype code. Nothing in `src/` is production code, and none of these dependencies belong in a shipped package.

## Reproduce

Needs Node 24 and a global Playwright 1.63 with Chromium and WebKit installed. Dependencies are pinned in `package.json` and `package-lock.json` and installed locally (`node_modules/` and `out/` are ignored by the local `.gitignore`).

```sh
cd experiments/002
PLAYWRIGHT_ROOT="$(npm root -g)" ./reproduce.sh
```

The script rebuilds metric tables from the font files, runs every browser condition (about 45 sessions, a few minutes), rewrites `evidence/002/data/` and `evidence/002/specimen/`, then runs the gate three times: with the estimator broken two ways, then restored. Expect exit codes 1, 1, 0.

To re-run only the analysis from the saved browser data: `npm run tables && gunzip -c ../../evidence/002/data/browser-raw.json.gz > out/browser.json && npm run analyze && npm run check`.

The separate [ELK cross-check](../../evidence/002/README.md#layout-retest) uses both spike installations and the recorded envelope. Its reproduction steps are in the report.

## Files

| File | Role |
| --- | --- |
| `src/corpus.mjs` | Reads the four checked-in story sources in place, extracts every label by role, adds the stress strings. |
| `src/metrics.mjs` | Table builder (fontkit, Node only) and the pure `measure` function under test. |
| `src/box.mjs` | Node maximum-box sizing over all states, built on an injected `measure`. |
| `src/browser.mjs`, `src/collect.mjs` | Playwright driver and the condition matrix. Writes `out/browser.json`. |
| `src/analyze.mjs` | Estimator against browser, margin, fallback envelope, ink, boxes, phone widths. |
| `src/verify-shaper.mjs` | Cross-check of the table against HarfBuzz without a browser. |
| `src/payload.mjs`, `src/specimen.mjs` | Payload and fingerprint data; specimen SVGs and screenshots. |
| `src/check.mjs` | Gate with the negative controls (`DEFECT=wrong-weight`, `DEFECT=kern-on`). |
