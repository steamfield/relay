# 08 · Prepare the first release

**Prepare artifacts in [024](../../RFCs/024-candidate.md).** Collect R4 in [026](../../RFCs/026-pilot.md). Finalize the same verified artifacts after [07](07-quality-review.md). Give a maintainer a package they can install into a clean site without borrowing any code from the examples.

## Work

- [ ] Include [platform](../../Examples/platform.md) and [shop](../../Examples/shop.md) with the guide. Document thick links in static graphs and stories, `%%@view`, neighbor IDs, copy/export scope and independent playback. Smoke-test the hierarchy from the packaged reader, site build and VSIX with scripts enabled and the static fallback where applicable. Exclude mock and archive assets from distributed artifacts.

- [ ] Confirm the project and distribution names, version, license and embedded asset permissions. Freeze the tested syntax and schema version. List any experimental API separately.
- [ ] Prepare a quick start for plain JS and Markdown. Lead with the unannotated graph. Add the smallest complete story, then explain step selection, meaningful posters, sender-first replies, sequential hops, blocked retries, resource ownership and reusable status rows. Explain where third-party Mermaid viewers stop. Include a paired light and dark SVG example with an adjacent explanation.
- [ ] Document supported forms, every diagnostic, known layout limits and how to keep unrelated Mermaid fences working. Include loading CSS, non-script fallbacks, cleanup and the effect of motion preferences.
- [ ] Produce a local distribution archive. Check that it includes the intended exports, types, CSS and license files. Ensure the package has no personal filesystem paths, original recordings or development-only assets.
- [ ] Have another R2 author act as maintainer for R4 from [Product](../../Product.md) against that archive in fresh Markdown and plain JS consumers. Re-run the complete verification suite on the archive. Compare the resulting fixtures with the reviewed build.
- [ ] Stage the library archive, static web distribution and VSIX from one revision. Record asset versions, minimum verified VS Code version, installation and removal instructions, preview mode and the supported Markdown subset. Smoke-test each artifact from a clean environment. Repeat the [R5 workflow](../../Apps.md) and document how to roll back the three artifacts independently.
- [ ] Include the reader embed, browser paste and extension quick starts. Explain the difference between graph fallback and an exported Relay still. Check the GitHub-compatible path with an ordinary Mermaid viewer and the available version evidence. Mark actual GitHub rendering unverified unless observed on an existing authorized example. No uploads for verification.

## Release decision

Collect the archive identifier, supported environments, Mermaid versions tested, comparison evidence and known limitations. Record how to roll back by restoring the previous package and rebuilding static figures, or by removing the transform and letting ordinary Mermaid draw the underlying graph. Schema mismatches must leave the existing static content available.

**Exit.** The tested library, web build, extension, usage guide and review record are ready for an explicit distribution decision. Registry and Marketplace publishing, deployment and modifying the original projects remain separate actions. [09](09-other-hosts.md) covers host expansion after v1.
