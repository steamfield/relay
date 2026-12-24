# RFC 016 · Ship the static compiler and SVG renderer

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 5

| Scheduling | Agreement |
| --- | --- |
| Requires | [011](011-source.md), [012](012-story.md), [013](013-geometry.md), [015](015-payload.md) |
| Can run alongside | [014](014-documents.md) |
| Directly unblocks | [017](017-player.md), [018](018-publish.md) |
| Owns | `src/core and src/render` |
| Product plans | [03](../Plans/02-static/03-source-and-story.md), [04](../Plans/02-static/04-layout-and-components.md) · [P0, P1, P2, P3, P5, P7](../Product.md#what-ships) |

Join the source, story, layout and payload modules behind the [core API](../Architecture.md#public-boundary). This is the first shipping vertical slice. A consumer can paste a supported flowchart in Node or a browser, obtain a readable still and inspect a selected outcome without starting a clock.

## Implementation

- [ ] Own orchestration in `src/core` and serializers in `src/render`. Separate parse and resolve from final layout so document callers can supply validated counts and boundary context before measuring. Keep the public single-block call independent of Markdown.
- [ ] Implement the [Switchboard component vocabulary](../DESIGN.md#component-vocabulary). Generate one render description for standalone SVG, server figures and later DOM updates. Layer group enclosures, routes, labels, components and event marks with clear terminals. Add concrete light and dark export colors and accessible text.
- [ ] Render compiler-selected lines verbatim with the same NFC display text, size, weight, family, whitespace, letter and word spacing, kerning off and ligatures off. Keep these settings explicit in standalone SVG. Compare inline output, `<img>`, a host that strips styles, print and the editor webview against the [002 specimens](https://github.com/steamfield/relay/tree/research-archive/evidence/002/specimen). Check actual ink, including overhang and unsupported glyphs.
- [ ] Generate page-unique prefixes for figure assets. Emit two responsive stills with one accessible description. Include the poster, compact summary, ordered text and inert payload as applicable. No inactive controls or clock on static output. A failed story compilation cannot silently yield a misleading graph.
- [ ] Replace foundation samples with real producers at each seam. Compare actual results to contract examples and reconcile drift explicitly.

## Acceptance

Build a plain HTML consumer and a Node renderer. Render checkout, billing, rr and Foreman at every settled outcome. Compare intrinsic bounds, serialized geometry and semantic text. Load exported SVG offline. Check duplicate figures, missing fonts, no scripts, print and both themes. Review a new graph and the reference stills at both widths using the [quality rubric](../Quality-bar.md#reference-floor).

**Exit evidence.** Save the public API example, package import graph, warm and cold timings, captures and designer/engineer scorecard. A below-floor default goes back to the responsible component before adding playback.

Record the decision and checks in `evidence/016/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
