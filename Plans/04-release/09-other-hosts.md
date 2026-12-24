# 09 · Extend support where authors already work

**After [08](08-package-and-handoff.md).** These are follow-up candidates. The first release includes the reader, Playground, desktop VS Code and remark. Publish the [host matrix](../../Apps.md) with tested versions and distinguish native playback, compatible graph fallback and exported stills.

## 09.1 · Obsidian

Start with [Reading View](https://obsidian.md/help/advanced-syntax) on desktop. Test whether a plugin can handle only marked fences without interrupting the built-in Mermaid renderer. Reuse the shared selector, compiler and player. Render locally and tear down players on note switches, embeds and plugin disable. Verify two views of one note, offline use, theme changes and unchanged Markdown after uninstall. Check Live Preview and mobile separately.

**Decision.** Advance if note authors want this workflow and the same document can coexist with ordinary Mermaid. If hooks conflict, test an explicit preview command before considering any new syntax. Keep a working SVG and text recipe available regardless.

## 09.2 · VitePress and markdown-it

Use [VitePress's Markdown plugin entry](https://vitepress.dev/guide/markdown) to test the markdown-it integration on a real documentation build. Reuse the shared block selector and recheck the markdown-it adapter against the [005 fixtures](https://github.com/steamfield/relay/blob/research-archive/evidence/005/README.md). The dedicated VS Code preview does not establish native markdown-it compatibility. Resolve asynchronous layout before emitting static HTML. Ensure no client-only placeholder replaces the no-script still. Test hydration, duplicate figures, route transitions, print, dark mode and a site deployed below the domain root.

**Decision.** Promote to a maintained adapter when the build and navigation tests pass and a consuming project needs it. Otherwise document the working static export path and the remaining limitation.

## Other destinations

GitHub READMEs need a useful fallback in v1. Verify the underlying Mermaid graph and paired light and dark SVG plus prose workflow in Plan 08. Do not promise custom playback on a host that cannot load the player. For other editors, record requests in terms of the actual job and test installation, document fidelity, local processing and removal before claiming compatibility. Reuse the [same fixture](../../Examples/relay-walkthrough.md) for each host.
