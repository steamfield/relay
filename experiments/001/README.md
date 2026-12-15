# Experiment 001 · ELK Layered vs Dagre

Spike for [RFC 001](../../RFCs/001-layout.md). Results and decision: [evidence/001](../../evidence/001/README.md).

Dependencies are pinned exactly in `package.json` and `package-lock.json` and installed locally. `node_modules/` is ignored. Requires Node 24.

```sh
npm ci
npm run reproduce        # regenerates evidence/001/{img,data}, runs tests and the negative control
npm test                 # acceptance checks only
npm run negative-control # inject a dropped link, expect failure, restore, expect pass
node src/explore.mjs elk '{"crossings":true}' platform base   # one-off scoring
```

| File | Role |
| --- | --- |
| `src/parse.mjs` | Development parser for the plain-flowchart subset plus `%%@kind`, `%%@subtitle`, `%%@rows`. Spike only. |
| `src/fixtures.mjs` | Reads fences from `Examples/platform.md` and `Scenarios.md`, hashes them, derives the reversed, added-worker and translated variants. |
| `src/measure.mjs` | Provisional rectangles from DESIGN tokens with conservative per-character advances. No font is loaded. |
| `src/engines/elk.mjs`, `src/engines/dagre.mjs` | Adapters. Same input rectangles, same normalized output. Relay corrections are named rules. |
| `src/relay-rules.mjs` | Engine-agnostic post-layout correction (group heading slot). |
| `src/score.mjs` | Scoring used for both engines. |
| `src/render.mjs` | Evidence SVG/PNG with defect markers. Not a Switchboard renderer. |
| `src/run.mjs`, `src/sensitivity.mjs`, `src/stack-probe.mjs`, `src/cold.mjs` | Matrix, text-size sensitivity, row-stacking probe, cold start. |
