# Phone width check · 14 December 2026

The [Orders and Payment client drawings](../../mocks/11-visual-languages.html#inside) and the Foreman phone composition use the full 360 CSS px. The article in [figure.html](../../mocks/figure.html) reserves 16 px on each side. Treat a hand composition as a target for arrangement. The available width for the generated figure comes from its host.

| Viewport | Article slot | Minimum type if uniformly scaled from 360 | Required behavior |
| --- | --- | --- | --- |
| 360 × 640 | 328 px | 10.93 px | Recompose both interiors and all three reference stories within the slot. Preserve 12 px type and expose navigation. |
| 320 × 640 | 288 px | 9.60 px | Reflow again. Prevent page overflow. Test the narrow fallback with a keyboard. |

These are measurements of the existing prototypes and a deliberately scaled copy in memory. They establish why scaling alone fails. They cannot show which layout algorithm will fit. Additional figure padding, borders or a persistent outline reduce the drawing area further. Measure the innermost content box. Compare stock Mermaid, Beautiful Mermaid and Relay in the same slot.

## Reproduce

From the project root with Node 24.21.0, Playwright 1.63.0 and its Chromium 153.0.8010.12 installed, run the following. The command shown uses a global Playwright install.

```sh
shasum -a 256 -c evidence/inputs.sha256
NODE_PATH="$(npm root -g)" node evidence/phone/measure.cjs
```

[The probe](measure.cjs) measures client width, slot scroll width and page scroll width for rr, Foreman and billing. It then measures the three independent, axis-aligned SVG compositions at natural size and after fitting each slot. It multiplies computed font size by the SVG screen transform. The [observed output](measure.txt) includes examples of affected labels. As a negative control, asserting that the natural composition already matched the article failed at 360 versus 328. Restoring the measured width assertion reproduced the output.

Carry the slot check into [009](../../RFCs/009-proof.md), [013](../../RFCs/013-geometry.md) and the [release review](../../Quality-bar.md#reference-floor). Repeat on actual generated text, controls and focus rings across supported browsers. A screenshot name ending in 360 cannot establish how wide the figure was.
