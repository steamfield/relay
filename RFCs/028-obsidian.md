# RFC 028 · Evaluate Obsidian Reading View

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Optional follow-up · Rank 13

| Scheduling | Agreement |
| --- | --- |
| Requires | [027](027-release.md) |
| Can run alongside | [029](029-vitepress.md) |
| Directly unblocks | End of this optional track |
| Owns | `experiments/028` |
| Product plans | [09](../Plans/04-release/09-other-hosts.md) · [P6, P8, P11](../Product.md#what-ships) |

Evaluate an optional Obsidian desktop Reading View integration after v1. Start with an author who needs to read a real note locally. Use the verified local package from 027 so the investigation measures host compatibility without changing the core.

## Experiment

- [ ] In an isolated vault, check whether marked fences and adjacent views can be handled once while ordinary Mermaid remains native. Use the mixed article, two panes of one note, an embed and the shop hierarchy.
- [ ] Exercise note switches, theme changes, offline reads, reduced motion and plugin disable. Verify accurate local diagnostics, no duplicate players and complete teardown. Compare Markdown before and after uninstall.
- [ ] If native ownership conflicts, try an explicit preview command. Document which contexts can show a static still or only the source. Treat Live Preview and mobile as separate decisions.

**Exit evidence.** Record host and library versions, a reproducible compatibility matrix and a recommendation to maintain an adapter or keep the [existing export workflow](../Apps.md#host-behavior). A positive result needs a consumer and a lifecycle owner. This evaluation does not extend the v1 support claim.

Record the decision and checks in `evidence/028/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
