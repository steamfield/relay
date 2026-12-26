# RFC 010 · Record decisions and set up the project

[Project tracker](../Plans/tracker.md) · [Engineering guide](README.md) · Architecture decision and foundation · Rank 3

| Scheduling | Agreement |
| --- | --- |
| Requires | [006](006-editor.md), [008](008-readers.md), [009](009-proof.md) |
| Can run alongside | This RFC joins or opens a workstream. No independent RFC overlaps it. |
| Directly unblocks | [011](011-source.md), [012](012-story.md), [013](013-geometry.md), [014](014-documents.md), [015](015-payload.md) |
| Owns | `project manifests, CI and contract fixtures` |
| Product plans | [02](../Plans/02-static/02-feasibility.md), [03](../Plans/02-static/03-source-and-story.md) · [P0, P2, P5, P6, P7, P10, P11](../Product.md#what-ships) |

The [working demo](../Plans/done/Proof-of-concept.md) is a product decision. The owner authorized local implementation of 010–016 on 15 December 2026. The [provisional record](https://github.com/steamfield/relay/blob/research-archive/evidence/010/README.md) separates the verified engineering results from acceptance, which still requires the listed prerequisites. For each prototype component, decide whether to keep it, replace it or keep only its tests. Check the decision against the full evidence before creating production dependencies.

Close the [feasibility plan](../Plans/02-static/02-feasibility.md) before landing production modules. The integration proof settles core behavior. The editor experiment and formative comparison settle which host path and reuse decisions the project can support.

## Decision record

- [ ] Review the [type comparison](https://github.com/steamfield/relay/blob/research-archive/evidence/002/README.md) on rendered graphs. Require design acceptance, native system metrics beyond macOS, Firefox, real 200% zoom and a test with host styles stripped. Record remaining platform gaps and their release checks. Choose a bundled face only with safe fallback, embedding approval and measured benefits in the reader, webview and offline exports.
- [ ] Reconcile the spike reports. Record the selected parser, type metrics, placement and routing responsibilities, clock, prepared representation, document strategy, navigation semantics and editor path. For each, link observations, rejected option, accepted cost and trigger to reconsider. Resolve contradictory recommendations against correctness and the [quality floor](../Quality-bar.md).
- [ ] Demonstrate connected views in the chosen editor prototype with the real grouping result. Review the [ELK regression results](009-proof.md#layout-cases-to-repeat), set the maximum solve attempts and choose a browser execution path using the cold and warm traces. Test the packaged `@steamfield/ui/playback` entry in a clean consumer without framework peers. Compare its behavior and import graph with the [pinned source](https://github.com/steamfield/relay/blob/research-archive/evidence/004/README.md). Use the local clock alternative if packaging or lifecycle requirements cannot be met. Check font licensing, package constraints and each budget miss. Update [Architecture](../Architecture.md) and any affected product contracts before creating production dependencies. Mark Plan 02 complete only when its evidence is present.

## Evidence that must remain separate

- **Generation.** Require the [integrated proof](009-proof.md) on the real Markdown fixtures with measured labels, visible terminals, named failures and reviewed images. A successful layout call cannot establish the visual floor.
- **Human use.** The [formative study](008-readers.md) owns the participant records for authoring, navigation and comprehension. Attach the actual responses and any retest. Keep the release pilot independent. If a task changes the source or interaction, rerun the affected technical cases and 009 before freezing contracts.
- **Host behavior.** Repeat the [side preview experiment](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md) with actual resolved views and the [verified token ranges](https://github.com/steamfield/relay/blob/research-archive/evidence/005/ranges.json). Include a stale response after reopening the same file at the same version in a new panel. Keep open any compatibility, trust or installation claim that only a placeholder exercised. Route final packaged checks to [023](023-vscode.md).

## Contracts to settle before parallel implementation

Use [009’s first checks](009-proof.md#first-integration-checks) as executable examples. Freeze the following decisions with real passing and failing inputs.

- Compare portable label and connector behavior in both Mermaid versions. Require distinct selected, warning with fallback, malformed and orphan-command results. Document any changes to the supported subset.
- Include `start`, `settleAt`, `end`, the selected step and the unstarted playhead. Run the same checkpoint through a direct player and a connected view.
- Specify the partial parse result for a failed child, its surviving siblings and its strict build error. Supply two same-name roots in one document, a healthy all-static tree and a corrupt index. Agree on the versioned index and its matching DOM identifiers before 014, 015, 018 and 019 work independently.
- Distinguish the compiler, precompiled player, explorer bootstrap and full reader import paths. Include the revised-document change protocol, active view and selected export step in session samples.

## Foundation

- [ ] Establish one TypeScript library with ESM subpaths and separate web and VSIX builds. Pin the chosen toolchain, lock dependencies and document fresh installation. Keep experiments and capture assets out of the dependency graph. CI must build and import the server entry without browser globals.
- [ ] Publish the minimum internal contracts in the [engineering guide](README.md#module-handoffs) as typed example values and test fixtures. Include timestamps, offsets, stable IDs, route samples, view membership and failure results. Mark examples as contract samples until real producers replace them.
- [ ] Give each module a public entry, colocated tests and an import check. Establish deterministic fixture extraction, browser and Node tests, bundle reports and a clean-consumer check. Assign one maintainer for package manifests and the shared lockfile while modules develop concurrently.

**Exit evidence.** A clean checkout runs the documented checks. Deliberately import a layout dependency from the precompiled player entry and verify CI rejects it, then restore the boundary. Five module owners can run their own contract tests with no sibling implementation installed. If any needs another module’s private representation, revise the agreement first.

Record the decision and checks in `evidence/010/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
