# RFC 002 · Measure type and component geometry

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Independent research spike · Rank 1

| Scheduling | Agreement |
| --- | --- |
| Requires | None. Start independently using the checked-in material. |
| Can run alongside | [001](001-layout.md), [003](003-grammar.md), [004](004-time.md), [005](005-markdown.md), [006](006-editor.md), [007](007-navigation.md), [008](008-readers.md) |
| Directly unblocks | [009](009-proof.md) |
| Owns | `experiments/002` |
| Product plans | [02](../Plans/02-static/02-feasibility.md) · [P0, P1, P5](../Product.md#what-ships) |

Choose a measurement strategy that produces the same line breaks on a build server and in a narrow browser pane. A few pixels of drift can push a label over a terminal. A bundled face also adds download and licensing costs.

## Experiment

- [x] Capture [fixed-width specimens](https://github.com/steamfield/relay/tree/research-archive/evidence/002/specimen) and per-string results for story labels, identifier and script stress cases, status boards, owners and missing glyphs.
- [x] Compare Atkinson Hyperlegible Next with system advances. Record font fingerprints, license notices and costs. No embedded face is approved for distribution by this experiment.
- [x] Compare loaded, late, failed and standalone SVG cases in Chromium and WebKit at two pixel ratios with CSS zoom. True browser zoom and Firefox remain open.
- [x] Estimate state boxes and phone widths, then [run ELK with both faces](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md#layout-retest). The specimen tests rows separately. 009 must measure the complete board, focus, boundaries and routes together.

**Handoff.** Use versioned system advances plus 1 px per measured line for 009. Compare the bundled specimen visually before 010, especially for agent and host identifiers. Require native font, export and browser checks before claiming portability. See the [measurement results and limits](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md).

## Decision

Choose the smallest legal option that passes the text floor and permits deterministic layout without browser globals. Save the worst mismatch by script and calculate the safety margin from the measured error. If no safe margin fits, split the rank or select another face. Never shrink one example.

**Exit evidence.** Return a specimen, per-string advance and bounding-box data, font fingerprints, payload costs and a proposed pure measurement signature. Record the minimum viable widths of both phone interiors for the layout rerun.

Record the decision and checks in `evidence/002/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
