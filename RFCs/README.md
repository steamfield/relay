# Engineering guide

Use the [project tracker](../Plans/tracker.md) to choose work. [Product](../Product.md) owns scope, [Language](../Language.md) owns authoring semantics, and [DESIGN](../DESIGN.md) owns visual behavior. [Architecture](../Architecture.md) describes the runtime. A research RFC describes a decision still to make. Evidence closes it.

The [execution review](Review.md) records the independent checks of all RFCs after the first research round and the unresolved cases that 008 and 009 must address.

## Project checkpoint

The [working proof of concept](../Plans/done/Proof-of-concept.md) comes before the remaining RFCs. Follow [POC-1 through POC-4](../Plans/tracker.md#working-proof-of-concept) under `proof/poc/`. They borrow behavior from later modules without starting their production implementations. Stop for the product owner to choose Proceed, Revise or Stop. A proceed decision opens the remaining study and integrated proof work. It cannot substitute for either result at 010.

**15 December 2026** · The owner approved early implementation of 010–016 after the Phase 2.1 review. See the [Phase 3 delivery record](../Plans/done/static.md). Keep the prerequisites below for final acceptance. The owner then approved early implementation of 017–019 for interaction parity. See the [Phase 4 delivery record](../Plans/done/interactive.md). The owner approved implementation of 020–023 after checkpoint `1372253`. See the [Phase 5 delivery record](../Plans/done/hosts.md). The owner approved 024 after that QA. See the [candidate delivery record](../Plans/done/candidate.md) and its [evidence](https://github.com/steamfield/relay/blob/research-archive/evidence/024/README.md).

## Scheduling

Rank is one plus the highest prerequisite rank. A rank is the earliest possible start assuming equal task lengths. It gives no duration estimate. **After the project checkpoint, use direct prerequisites for scheduling.** An RFC with no prerequisites needs only the repository, its own tools and any participants named in that RFC. The “Can run alongside” row lists every RFC outside its prerequisite and downstream chains. Each listed RFC still needs its own direct inputs. The author and navigation exercises in 003 and 007 feed [008](008-readers.md), which owns all formative participant observations. This lets 009 test the technical results before participants are available. Both the observed results and any resulting retests are required to close 010.

| When capacity is limited | First action | Reason |
| --- | --- | --- |
| Starting research | Start [layout](001-layout.md) and verify the [study materials](008-readers.md) before arranging sessions. Run type measurements alongside layout if possible. | Geometry has the largest visible gap. Scheduling people can take longer than implementation. |
| Owner approves the working demo | Expand the approved demo in [009](009-proof.md) while formative work finishes. | Editor choice and participant findings are required for [010](010-foundation.md). They do not change the mechanics of a prototype rerun. |
| Foundation accepted | Prioritize 011, 012, 013 and 015 for the first static output. Start 014 in parallel. | Document resolution joins at the explorer and publisher. The single-block compiler can finish first. |
| Static renderer passes | Start 017 and, once 014 passes, 018. Start 019 when 014 and 017 pass. | Static publication can proceed during playback work. Both paths must meet in 020. |
| Reader accepted | Assign 021, 022 and 023 to separate owners. | The shell and editor modules use the same revision contract. The packaged round trip happens in 024. |
| Candidate frozen | Start 025 and 026 independently on the same digest. | A change to a reviewed artifact invalidates affected results. Keep an immutable copy until the release decision. |

### Prerequisite graph

An arrow means the preceding RFC supplies a required result. The root tracker lists every direct edge. The two final investigations are outside v1. On the longest prerequisite chain, a delay in 016 or 017 delays the explorer, reader and all three app builds. Keep the 014 and 018 results ready for those joins.

```mermaid
flowchart TB
  r01[001 Layout] --> proof[009 Integrated proof]
  r02[002 Type] --> proof
  r03[003 Grammar] --> proof
  r04[004 Time] --> proof
  r05[005 Markdown] --> proof
  r07[007 Navigation] --> proof
  r06[006 Editor] --> base[010 Foundation]
  proof --> base
  r08[008 Readers] --> base
  base --> source[011 Source]
  base --> story[012 Story]
  base --> geometry[013 Geometry]
  base --> documents[014 Documents]
  base --> payload[015 Payload]
  source --> render[016 Static rendering]
  story --> render
  geometry --> render
  payload --> render
```

The second graph continues at the document and rendering boundaries. Both diagrams are plain flowcharts.

```mermaid
flowchart TB
  documents[014 Documents]
  render[016 Static rendering]
  render --> player[017 Playback]
  documents --> explorer[019 Explorer]
  player --> explorer
  documents --> publish[018 Publishing]
  render --> publish
  explorer --> reader[020 Reader]
  publish --> reader
  reader --> read[021 Read view]
  reader --> edit[022 Playground]
  reader --> code[023 VS Code]
  read --> candidate[024 Candidate]
  edit --> candidate
  code --> candidate
  candidate --> review[025 Assurance]
  candidate --> pilot[026 Pilot]
  review --> release[027 Distribution]
  pilot --> release
  release -.-> notes[028 Obsidian]
  release -.-> sites[029 VitePress]
```

## Research protocol

For the working demo, record one result in `evidence/poc/README.md` using the [handoff fields](#closing-an-rfc). Keep the product decision on the project tracker. For numbered research, keep each experiment under its own `experiments/NNN/` directory with isolated dependencies and a local command that reproduces the result. The project proof uses `proof/poc/`. The integration spike records the approved revision there and uses `proof/009/` for the expanded checks. Reuse working components and fixtures. Avoid two competing renderer implementations. Never require another spike's unfinished parser, library scaffold or test runner. Hand-entered data is acceptable for a focused experiment. Record every substituted input and replace it with real output in 009 or 010. Keep prototype dependencies out of shipped packages.

Start with the smallest comparison that could disprove the preferred option. Record the decision to be made and the stopping condition before running it. If neither option passes, identify the smallest reproduction, one next experiment and affected downstream contracts. A well-supported rejection can close a question when it selects a workable alternative. An unresolved prerequisite stays open.

Keep one source copy of each [reference story](../Scenarios.md), [platform](../Examples/platform.md), [shop](../Examples/shop.md) and [mixed article](../Examples/relay-walkthrough.md). Record source digests and derivations for variants. The [active mock pack](https://github.com/steamfield/relay/blob/research-archive/mocks/README.md) supplies comparisons only. Preserve the original sites and all input documents.

## Module handoffs

The foundation RFC owns the initial typed samples and dependency checks. These are the minimum agreements needed for concurrent implementation. The spike results can change the representation before [010](010-foundation.md) closes. Each producer owns its implementation and public entry. Consumers use the agreed sample values until the integration RFC replaces them with the producer.

| Producer | Output or operation | Consumer and invariant |
| --- | --- | --- |
| 011 | Parsed block with node and group tables, ordered edges with an ID each, commands, spans and diagnostics. Retain an unambiguous view declaration on body failure | 012 and 014 consume local IDs. 016 owns orchestration. Preserve source offsets separately from rendered labels. Everyone names a link by its ID and finds one between two parts with `linkBetween`. |
| 012 | Prepared story with separate start, final arrival and end times, step outcomes, sampler, state inventory and transcript | 013 measures the inventory. 017 samples elapsed time. Public story results carry no DOM or timer handles. |
| 013 | Layout variants with component bounds, group boxes, routes, arc lengths, label boxes and semantic target IDs | 016 writes SVG. 017 switches between prepared paths. No runtime graph solve. |
| 014 | Ordered document blocks, selection, source maps, view index, outside neighbors and errors | 019 uses the index. 018 provides block parsing and final preparation. The resolver consumes records and never imports a host or renderer. |
| 015 | Versioned scene and view index encoders and decoders, bounded fields, typed validation results | 016 emits scene data. 018 emits the index, including for static trees. 017 and 019 validate before attaching. 019 checks root-local DOM targets. Avoid pulling server compilation into the browser. A team's palette travels once: in the index of connected views, or in the scene of a story on its own. |
| 016 | Parse, finalize with optional resolved context, serialize, plus the [single-block public API](../Architecture.md#public-boundary) | 018 resolves sibling context between parse and finalize. A standalone call skips document resolution. Both paths produce the same still for the same context. |
| 017 and 019 | Per-figure controller, checkpoint operations and one explorer per connected root | 020 mounts each root once. Only the active child can run. A page that mounts published figures awaits `loadPlayers` first. A checkpoint records time, mode and selected step with the scoped view identity. |
| 018 | Prepared article, scoped figures, ordered fallback, diagnostics and remark transform | 020 consumes the shared preparation entry. A strict site rejects a selected failure. An interactive article preserves valid neighbors. |
| 020 | Reader controller and revision-checked document session | 021 owns the browser shell, 022 owns the editing pane, 023 owns extension lifecycle. Use a document key, revision, block range and active path. One session owner applies edits. |
| 024 | Immutable manifest, packages, guides, validated pilot materials and test environments | 025 and 026 independently attach evidence to that exact digest. 027 verifies agreement before handoff. |

Keep inward dependencies explicit. Pure source, story and view resolution code sees plain data. Layout owns the engine adapter. Each host converts its own tokens, policies and coordinates at entry. Runtime code may import the pure sampler and validation functions directly through their small module entries. Avoid a shared barrel that also exports the compiler.

### A cross-module change

When adding a field to the prepared scene, update the typed example and incompatible-input case first. The producer and each consumer must agree on its meaning. Record the schema version decision and repeat both a clean server build and a browser mount from the previous payload. For incompatible data, preserve the poster and report a diagnostic. Assign one owner to shared manifests or fixture edits during concurrent work.

## Closing an RFC

Record results in `evidence/NNN/README.md` relative to the project root. Create the result file when work starts. Put the RFC, responsible person and date first. Include the exact revision or digest, pinned tools, commands, input variants, device and viewport where relevant. Link to the decision, observations, rejected options, known limitations, affected consumers and conditions for reopening. State which checks remain untested. Avoid participant names, imported source, absolute personal paths and any unrequested telemetry.

For implementation changes, test through the public interface. Introduce the precise defect the assertion should catch, show the expected failure and restore the code before recording the passing run. Check the complete result including failure recovery. For browser work include keyboard use, reduced motion and teardown. Keep local diagnostic codes, stage durations and operation IDs available for investigation without recording document contents.

Update only the owning row in the [tracker](../Plans/tracker.md) with the result link. Mark Done when the exit evidence meets the RFC’s decision criteria. A completed research comparison may recommend rejecting a technique. The integrated proof, foundation and release gates require passing evidence. A report containing unresolved required failures stays open. A changed decision requires updating the affected spec, contract samples and direct consumers. Reopen any dependent work whose evidence became invalid. Preserve previous decisions with a link to the replacement.
