# Execution review · 14 December 2026

**Schedule update after review.** The [project-wide working demo](../Plans/done/Proof-of-concept.md) now comes first. Stop for an owner decision before full RFC work resumes. The reviews below covered the original 29 RFCs. The new checkpoint was added afterward.

**Original recommendation.** Start [009](009-proof.md), prepare [008](008-readers.md) in parallel and hold [010](010-foundation.md). Two independent devil’s advocate reviews covered every numbered RFC after the first research round. One traced technical dependencies and experimental evidence. The other checked the product requirements, design floor, support apps and study protocols. Both reached this recommendation. The dispositions below include corrections made after their reviews.

The [tracker](../Plans/tracker.md) and [guide](README.md#scheduling) agree on 29 RFCs, 13 ranks and 37 direct dependencies. No cycle or incorrect parallel assignment was found. The main risks came from agreements between modules and what the proposed tests could actually establish.

## Findings that change execution

| Finding | Action and evidence |
| --- | --- |
| A selection skipped the reading pause | Corrected the [navigation experiment](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#motion-preference-retest). Five failing checks exposed the difference. The restored run passed 30 model tests and 152 Chromium checks. The real player still needs the same assertions. |
| Valid Markdown could lose a diagram or hide a sibling | [Cross-parser checks](https://github.com/steamfield/relay/blob/research-archive/evidence/003/README.md#cross-parser-cases) and [combined document failures](https://github.com/steamfield/relay/blob/research-archive/evidence/007/README.md#document-limits-found-during-review) are now [first checks in 009](009-proof.md#first-integration-checks). These remain open for integrated code. |
| Study controls and phone content changed the question | Retired the mock URLs from participant use. The [008 protocol](https://github.com/steamfield/relay/blob/research-archive/experiments/008/protocol.md) requires a separate verified presentation. The author and Shop exercises are independent. No participant evidence exists yet. |
| Unassigned index validation left a failure path uncovered | 014 resolves each run, 015 owns encoding and validation, 018 publishes it, 019 verifies actual targets and 020 checks recovery across roots. 010 supplies example records and damage cases for parallel work. |
| A poster-only exporter could pass | The [app walkthrough](../Apps.md#walkthrough-for-acceptance) checks nonposter outcomes, detached child copy and conflicting source and preview targets. |
| Complete reports could conceal a failed release | 024 prepares and freezes the comparison materials. 025 owns review in the actual page context. 026 collects the [pilot results](../Quality-bar.md#release-pilot). 027 requires the complete set to pass. |

## Review by RFC

| RFC | Disposition |
| --- | --- |
| [001](001-layout.md) | ELK is suitable for comparison. The proof must route around headings, separate animated sends and preserve peer order. |
| [002](002-type.md) | System advances are provisional. Compare rendered type and compact layouts in 009. Check native platforms and export behavior in 010. |
| [003](003-grammar.md) | Two Mermaid versions agree on the original corpus. Portable label and compact connector cases now have explicit expected behavior. |
| [004](004-time.md) | Keep the guarded clock and step checkpoints. Verify real paint and background tabs in 009. |
| [005](005-markdown.md) | Verified token edits support the proof. Separate a self-link repair from a valid repeated-token edit. Full replacement belongs to 014. |
| [006](006-editor.md) | The dedicated VS Code preview isolates ownership. Repeat using real grouping in 010 and installed artifacts in 023–024. |
| [007](007-navigation.md) | Use the corrected settlement traces. The placeholder document parser still loses roots and siblings. Keep those failures visible in 009. |
| [008](008-readers.md) | Prepare the study independently. Verify the controls, complete content and timing in all 18 conditions before story sessions. Record actual participant outcomes. |
| [009](009-proof.md) | Start with the four integration checks. Generate real layouts, compare full-size references, then evaluate playback, navigation and cost. |
| [010](010-foundation.md) | Require 008, 009 and editor evidence. Freeze partial failures, scoped identities, clock times, payload samples and host fallbacks before parallel work. |
| [011](011-source.md) | Separate syntax failures from recognized outside-subset forms. Keep a reliable view declaration even when the body fails. |
| [012](012-story.md) | Emit step start, last arrival and end separately. Share outcomes across inspection, export, checkpoints and narration. |
| [013](013-geometry.md) | Measure the full state inventory and protect animated paths. Verify actual type and ports after transforms. |
| [014](014-documents.md) | Scope membership by root and revision. Recover valid siblings. Never apply edits to an uncertain source range. |
| [015](015-payload.md) | Validate the connected index as well as scenes. Exercise damaged static trees and cross-root references. |
| [016](016-render.md) | Join the four compiler modules using fixture context until real document assembly. Verify standalone stills without a clock. |
| [017](017-player.md) | Restore the actual settlement instant. Check focus and Continue on final-step selection. |
| [018](018-publish.md) | Run the same document cases through strict and interactive paths. Serialize a validated index per root independently of browser work. |
| [019](019-explorer.md) | Validate scoped DOM targets before hiding anything. Preserve other roots on failure and verify the same cursor as standalone playback. |
| [020](020-reader.md) | Join publisher and explorer. Test document replacement, bounded work and identical roots in one article before handing off to hosts. |
| [021](021-read.md) | Use the session contract and simulated Edit handoff. Preserve unsaved work and source location. |
| [022](022-playground.md) | Default connected copies to the whole system. Check detached children and export a selection other than the poster. |
| [023](023-vscode.md) | Separate cursor and preview export targets. Check panel generation at save time and test the installed extension. |
| [024](024-candidate.md) | Integrate actual builds and freeze all study materials, comparator revisions and answer keys before the pilot. |
| [025](025-assurance.md) | Own the real-page substitution, retained diff and visual, accessibility and performance review. |
| [026](026-pilot.md) | Collect two R1 comparisons per ballot, time first paste before R2, score recovery separately and use one clock for the entire R6 journey. |
| [027](027-release.md) | Require all mandatory outcomes on one candidate. A failed threshold blocks handoff even if both reports exist. Distribution remains local. |
| [028](028-obsidian.md) | Optional after v1. Check an actual note and lifecycle against the verified local package. |
| [029](029-vitepress.md) | Optional after v1. Independently verify static site compilation, client navigation and teardown. |
