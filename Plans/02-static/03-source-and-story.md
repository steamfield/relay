# 03 · Compile one Markdown block into a story

**Start after [02](02-feasibility.md).** The deliverable is a developer-facing compiler that can explain every step as text. It must support both [reference stories](../../Scenarios.md) before integrating the production player. The earlier [proof](../done/Proof-of-concept.md) exercises a smaller subset in isolation.

## Work

- [ ] Parse `==>`, `gateway`, `external` and `%%@view` per [Language](../../Language.md). Retain local source spans and authored thickness. Compile the same graph with and without a story. Prove that reordering equal branches or lengthening retries never changes the emphasis and no static preference implies a hold.
- [ ] Expose validated node, group, direct neighbor and view declarations for the document layer. Test missing markers, malformed paths and duplicate metadata. Keep single-block compilation independent of the document. Use the [platform](../../Examples/platform.md) and [shop](../../Examples/shop.md) as permanent fixtures.

- [ ] Establish the TypeScript library, test runner and repeatable local checks. Keep browser dependencies outside the core import. Turn the examples in [Language](../../Language.md), [Product](../../Product.md) and Scenarios into named fixtures with a drift check.
- [ ] Implement graph scanning, line mapping, group and link resolution, the version marker and ordered commands. Document which inputs are selected and which belong to Mermaid. Keep source offsets for every declaration and use.
- [ ] Validate limits, roles, allowed states, owner links, labels, outcomes and ordered summary rows. Resolve a send by its forward edge first, then the reverse. Reject unknown IDs, repeated writes within a phase, acquiring a held resource, releasing a free one and blocked acquisitions.
- [ ] Compile timings and settled snapshots, derive board rows and owner names, and generate the graph inventory and transcript. Expose the internal pure frame sampler to the renderer. Keep the public boundary described in [Architecture](../../Architecture.md).
- [ ] Exercise the authoring task with a text trace. If users confuse reply direction or need to repeat state, revise the draft before promising compatibility.

## Proof

For every phase and settled step assert the full caption, node states and details, owners, mirrored rows, active routes, direction, progress and transcript. Sample the instant before, at and after departures, arrivals and the final boundary. Seek in shuffled order. Compare each result with a fresh evaluation at the same time. Verify both directions when two edges coexist. Exercise a repeated link in successive phases, a refused transfer and a completed task that retains ownership. Check that a multi-hop story still has one index entry per caption. Rename a caller and verify that every owner display follows the new name.

Include CRLF, whitespace, escaped strings, Unicode, wrong types, empty source, invalid numbers, unsupported Mermaid features, misspelled commands, unknown versions, conflicting declarations and one input at each limit plus one above. Include unknown tones, orphan separators, duplicate summary targets, short read time and a four-phase transfer. Check code, file position and repair. Compare graph meaning in both pinned Mermaid parsers with the annotations present and stripped.

**Exit.** A contributor can read the resulting transcript and answer both questions about each story. The checkout retry shifts later times exactly as documented. Deliberately reverse a reply and then leak an owner through a release. Confirm each failure is caught before restoring the code. Continue to [04](04-layout-and-components.md).
