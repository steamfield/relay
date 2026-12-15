# RFC 029 · Evaluate VitePress and markdown-it

[Project tracker](../README.md#project-tracker) · [Engineering guide](README.md) · Optional follow-up · Rank 13

| Scheduling | Agreement |
| --- | --- |
| Requires | [027](027-release.md) |
| Can run alongside | [028](028-obsidian.md) |
| Directly unblocks | End of this optional track |
| Owns | `experiments/029` |
| Product plans | [09](../Plans/04-release/09-other-hosts.md) · [P6, P8, P11](../Product.md#what-ships) |

Evaluate a static documentation adapter against the verified local package from 027 when a project needs it. Prove that asynchronous compilation can finish before publication and that client navigation preserves the static explanation.

## Experiment

- [ ] Build a small documentation site using the [host plan](../Plans/04-release/09-other-hosts.md). Test a prebuild transform against a token adapter that uses already prepared figures. Inspect final HTML for real SVG, complete outcomes and untouched unrelated diagrams.
- [ ] Exercise adjacent views, duplicate figures, a deployment subpath, disabled scripts, print, dark mode and repeated route transitions. Verify hydration creates one controller per active root and releases observers when the page leaves.
- [ ] Break a selected block in an indented fence. Check that the build diagnostic identifies the original file and line. Remove the plugin and verify the article remains readable through ordinary Mermaid and adjacent prose.

**Exit evidence.** Compare build time, precompiled page cost and integration complexity. Recommend an adapter only if a consuming project needs it and the build and navigation checks pass. Otherwise document a static export recipe. The Obsidian decision has no bearing on this experiment.

Record the decision and checks in `evidence/029/README.md` using the [handoff format](README.md#closing-an-rfc). Update the tracker with the owner, state and evidence link.
