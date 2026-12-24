# RFC 015 · Validate and serialize prepared scenes

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Implementation · Rank 4

| Scheduling | Agreement |
| --- | --- |
| Requires | [010](010-foundation.md) |
| Can run alongside | [011](011-source.md), [012](012-story.md), [013](013-geometry.md), [014](014-documents.md) |
| Directly unblocks | [016](016-render.md) |
| Owns | `src/payload` |
| Product plans | [04](../Plans/02-static/04-layout-and-components.md), [05](../Plans/03-motion/05-playback.md), [06](../Plans/03-motion/06-publishing.md) · [P5, P6, P7](../Product.md#what-ships) |

Define the versioned handoff between the compiler and a prebuilt page. The browser should be able to reject a damaged figure and leave the original explanation readable. Own the small validator and serializer in `src/payload`, independently of compiler and DOM code.

## Contract

- [ ] Encode prepared layouts, scope-local IDs, route distance samples, permitted state transitions, story times, poster and text references. Exclude raw Markdown, file locations, engine objects, callbacks and editor-only metadata. Encode [step-entry checkpoints and timed writes](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md#scale-retest). Validate continuity between the last settled phase and the next checkpoint. Reject inconsistent state, owner or detail even when the fields are individually valid. Keep a single representation across story sizes.
- [ ] Own the versioned view index encoder and decoder for connected roots, including static trees without a timeline. Validate bounds against the document limit before traversal. Check a single root, unique scoped IDs, source order, parent and target existence, acyclic containment, valid outside neighbors and interior counts. Reject duplicate, orphaned, cyclic, oversized and cross-root entries. Leave a healthy neighboring root usable.
- [ ] Validate the type profile and metric revision against the figure before enhancement. Unknown or mismatched profiles retain the static explanation. Keep advance tables out of the player. Validate schema version, discriminants, numeric bounds, reference integrity, field sizes, ordered times, route progress and resource limits before allocating or patching a scene. Reject unsupported versions explicitly. Keep generated element names and style keys on an allowlist.
- [ ] Escape each serialization context independently. Test quoted labels and markup-like text as inert content. Support a restrictive host policy with external CSS and a separate bootstrap. The player reads only bounded data and scoped targets.
- [ ] Return `E_PAYLOAD` with contextual location and preserve the static result on incompatibility. Report internal surprises to the host with their cause. Do not log source text or identifiers to remote services.

## Acceptance

Round-trip every contract fixture and compare all observable frame and text fields. Try malformed shapes, missing or repeated targets, nonfinite distances, impossible times, oversized arrays and a mismatched version. Measure compressed validator cost separately from scene bytes. Verify a browser-only import graph has no compiler dependency.

**Exit evidence.** Keep valid, corrupt and incompatible samples, the byte report and a compatibility rule for the next schema version. Confirm the server serializer and browser decoder agree on all fixtures.

Record the decision and checks in `evidence/015/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
