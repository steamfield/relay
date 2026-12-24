# 01 · Switchboard design handoff

**Direction selected. Proceed to [02](../02-static/02-feasibility.md).** The designer delivered the [active pack](https://github.com/steamfield/relay/blob/research-archive/mocks/README.md). Use [DESIGN.md](../../DESIGN.md) for required behavior and [Language.md](../../Language.md) for source semantics. Do not start another visual direction exercise. Review generated output with the designer as the renderer takes shape.

## Decisions

- Use Switchboard for ordinary diagrams, stories and interiors. A service, gateway, store and external dependency should be distinguishable without color. Waiting gets the solid amber treatment. Keep the original rr and Foreman experiences as the minimum desktop and mobile bar.
- The default embed shows the diagram, caption, step position and controls. One disclosure holds the detailed walkthrough. In compact mode focus on the active participants and preserve access to the whole map.
- Include [nested diagrams](../../specs/2026-12-14-nested-diagrams.md) in v1. A stacked component and child count lead into its diagram. Keep the path, outside neighbors, optional outline and an exact paused return. Author with adjacent `%%@view` fences in one Markdown file.
- Respect static `==>` emphasis. Give unmarked branches equal weight. A longest-route guess can accidentally highlight a retry or change on reorder. In a story, only a real hold gets the heavy ownership line.

## Handoff evidence

| Compare | What remains open | Owner |
| --- | --- | --- |
| [Hand composition](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/languages/platform-switchboard-1120.png) and [prototype](https://github.com/steamfield/relay/blob/research-archive/mocks/screenshots/figures/platform-plain-1120-light.png) | Automatic grouping, split ranks, short routes and stable label placement | [02](../02-static/02-feasibility.md), then [04](../02-static/04-layout-and-components.md) |
| [Nested interiors](https://github.com/steamfield/relay/blob/research-archive/mocks/11-visual-languages.html#inside) and [shop journey](../../Examples/shop.md) | Two-column layout by rule, tree and diagram agreement, deep navigation and restoration | 02 and [06d](../03-motion/06d-nested-diagrams.md) |
| [Plain and animated references](https://github.com/steamfield/relay/blob/research-archive/mocks/index.html) | Font choice, contrast, real motion, Cinegram, reader comprehension and existing [study protocol](https://github.com/steamfield/relay/blob/research-archive/mocks/study/README.md) | 02, [05](../03-motion/05-playback.md) and [07](../04-release/07-quality-review.md) |
| [Mixed document](../../Examples/relay-walkthrough.md) | Inline reader, source/preview switching, narrow editor, stale output, repair and export | [06](../03-motion/06-publishing.md) through 06d |

The selection settles the visual language. No reader study, motion review, automatic layout comparison or release gate is marked passed by this handoff.
