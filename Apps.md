# Where people read and write Relay diagrams

A developer pastes a diagram into a browser, copies the marked fence into a README and edits it in VS Code. A teammate opens the whole Markdown file in the reader. A documentation build publishes the same diagram as SVG with optional playback. The source, step names and explanation should survive every move.

Ship a web app with **Read** and **Playground** views, a reusable Markdown reader for embedding that experience, and a desktop VS Code extension. All three use the [same language](Language.md) and [same player](Architecture.md). The existing remark integration remains the path for generated sites. No sign-in, server-side rendering service or workspace setup is required to try an example.

## 1. Read a Markdown document

**Job.** A teammate sends me a README. I want to understand the diagram in context without installing a build tool.

- Open a local UTF-8 `.md` file using a file chooser or drop target, or paste a whole document. Render headings, paragraphs, lists, blockquotes, tables, links, inline code and fenced samples in reading order. Support CommonMark plus GitHub-style tables. Do not execute MDX, raw HTML, directives or document scripts.
- Turn each selected fence into a responsive inline SVG figure in its original location. Group adjacent view fences into a single explorer after enhancement. Static maps have no player. Stories open on the specified poster with compact controls and one Walkthrough disclosure. Preserve the article's scroll position when switching steps.
- Show the source and original line range on request. “Edit diagram” opens that block in Playground while retaining the original document in memory. Apply an edit explicitly to that block only. Return to its location. Offer a download of the revised Markdown. Opening a file never writes over it.
- An unsupported unmarked graph stays readable as code with a short explanation. An invalid story displays a diagnostic where the diagram belongs. A broken middle block cannot erase the surrounding article or stop a valid neighboring player.
- Handle an empty file, no diagram, invalid encoding, oversized input and cancelled selection explicitly. Preserve the previous document if a new file cannot be opened. Warn before discarding unsaved edits.

The embeddable reader renders the same document into a host element without file controls, editor UI or a required framework. It is suitable for an app that already owns the Markdown string. A site that needs a no-script initial render uses the build adapter in [Plan 06](Plans/03-motion/06-publishing.md).

## 2. Paste and render in the browser

**Job.** I want to see whether the diagram is worth using before installing a package.

1. Start with an immediately editable example or paste over it. Accept the bare body of any type Relay draws, a single fenced diagram or a complete Markdown document. Use a Markdown parser to find real fences. A single diagram with surrounding prose stays a document. For several diagrams, show Read with a list of headings and line ranges. Never silently discard all but the first.
2. Show the result without a Run button. Keep the editor and preview side by side when space allows. On a phone switch between Source and Preview without losing the cursor, scroll position or selected step. Provide the plain checkout and all [reference stories](Scenarios.md) as replaceable examples.
3. Edit a label, add a reply or jump to a blocked request. A successful edit pauses on the previously selected step if its ID survives, otherwise returns to the poster. On invalid input pause the last good result, label it “Previous version”, show the diagnostic beside the source and disable stale exports. The first invalid edit with no prior result shows the diagnostic alone.
4. Set colors in the **Colors** panel. It lists [the ten roles](docs/colors.md) for light and for dark, each with a color field and a text field that takes any color Relay accepts. A role that isn't set shows Relay's color and says so. A change redraws the diagram and keeps the open view and the step, and a pair that is hard to read shows its warning beside the role. **Copy as options** copies `colors: { … }` with only the roles that were set. **Relay's colors** clears them, and can be undone. The colors survive a reload, and **Download SVG** uses them.
5. **Hide source** gives the preview the whole window, and **Show source** brings it back. An error or **Edit this view** brings it back too. Under the preview, **Auto** draws for the width of the pane, **Desktop** for a desktop page and **Phone** for a phone, whatever the size of the window. A sheet that is wider than the pane is scaled down to fit. The zoom buttons, a pinch or Ctrl with the wheel zoom, and dragging the drawing or scrolling moves it.
6. **Copy Markdown** returns a complete `mermaid` fence. For a bare or unmarked supported graph, add `%%@relay 1` once to the copied version for marker-only hosts. Preserve the editor text. For an existing marked fence keep its source intact. **Download SVG** exports the last explicitly selected settled step or the poster by default. It saves the size on screen. The arrow beside it saves the desktop size, the phone size or both. Display the chosen step, layout and light or dark theme before saving. Playback position alone never changes the export target. **Copy explanation** provides the ordered text equivalent for static destinations.
7. If clipboard access fails, present selectable text. If the download fails, retain the source and offer retry. Keep drafts in memory. The preview's size and whether the source is hidden survive a reload. No silent sharing, project accounts or cloud history in v1.
8. Playground is the page's own address, with nothing after it. **Copy link** copies an address that holds every diagram in the document and none of the text around them. The diagrams are in the part after `#`, which a browser never sends to a server. Playground makes a link only when asked. It's off while there's no diagram, an error or a drawing in progress. Opening a link shows its diagrams as an unchanged draft, and the address keeps the link until the draft is edited, so a reload works. A link never replaces a changed draft without asking. A damaged link, one from a newer Relay and one that holds too much are each explained. The `relay` command and its MCP server make the same links. No analytics run here. If any are added, they must drop the part after `#`.

[Mermaid Live Editor](https://mermaid.js.org/intro/getting-started.html) establishes the paste-and-preview workflow. Relay adds inspection of a particular outcome and a way back to the original article.

## 3. Work in VS Code or Cursor

**Job.** I want to edit the Markdown already in my repository and see the same result I will publish, including unsaved edits.

Offer **Relay: Open Side Preview** and **Relay: Show All Views** in the Command Palette and under **Relay** when someone right-clicks a Markdown file in Explorer. In the editor title bar, use the Relay button for the side preview and the **…** menu for all views. The side preview follows the next Markdown file you focus. Other tabs leave its view and step alone. After the tab closes, follow the file on disk. Keep the drawing if the file disappears and redraw it when it returns. A dedicated panel beside the source uses the shared reader for plain diagrams, plans and marked stories, including unsaved edits. Keep unsupported Mermaid visible there as source. The standard [Markdown preview](https://code.visualstudio.com/docs/languages/markdown) remains available for native Mermaid. Explain the two commands at installation. The [coexistence experiment](https://github.com/steamfield/relay/blob/research-archive/evidence/006/README.md) showed that another extension could claim every marked fence before Relay’s native hook ran.

- Offer **Insert Relay Diagram** at the cursor and **Export Diagram as SVG**. From the editor, target the fence containing the cursor. From a preview, target the displayed view. With no unambiguous source target, ask the author to select one. Show the path and step before saving, especially if the preview and cursor differ. Use editor edits that undo normally. Do not rewrite an existing diagram on opening or saving.
- **Relay: Show All Views** puts every drawing of the document on one page with its size, so an author can check a large system without opening its parts one by one. Errors and warnings are listed above the drawings, so a broken diagram is never just missing. It follows edits. `relay.columnWidth` sets the column that drawings and warnings are judged against.
- `relay.colors` takes the same [colors](docs/colors.md) as a site, and the preview, the page of all views and exports follow it. A color that is hard to read, or that Relay can't use, is explained in the preview and never blamed on the document. With an unusable one, the drawing falls back to Relay's colors.
- Rename Symbol on the ID of a part, participant, state, table, class or task changes it in every place that means the same one, including what a plan says it changes. The marks of a state diagram can't be renamed: starts, ends, choices, splits and joins. A rename that would change what another part means is refused with the reason, and the document stays as it was.
- Highlight Mermaid and Relay commands, offer snippets, complete commands and arguments, and explain commands on hover. For every open Markdown file, even without a preview, offer verified quick fixes and report errors and warnings in Problems with the correct file and range. The preview offers a direct jump to the failing line. Clear stale errors after repair, fence deletion or file close. Changing tabs must never associate a preview or diagnostic with the wrong document.
- Use the editor theme and high-contrast settings, respect reduced motion and support keyboard navigation. No remote compiler, workspace code execution or dependency on a project's installed packages. Declare and test the actual [Workspace Trust behavior](https://code.visualstudio.com/api/extension-guides/workspace-trust).
- Target stable VS Code desktop first. Verify a packaged VSIX on a clean profile. Test compatible editors separately before naming support. Notebook cells, chat renderers and a graphical canvas editor are outside v1.

## 4. Edit local files in a browser

The [command](docs/command.md) checks files, folders and quoted patterns. Its local preview follows the selected files and saves edits on request. If both copies changed, ask which to keep before writing. Other sites cannot read or write the files through the preview.

## Nested diagram workflow · v1

Use [the shop](Examples/shop.md) for the [nested navigation task](specs/2026-12-14-nested-diagrams.md). In Read, a connected set occupies one location in the article after enhancement. Explore from the map or its outline. In Playground, **Edit this view** targets the current fence and **Copy system** copies the full run of fences, including separators. For a connected view, make **Copy system** the default portable copy. Keep single-fence copy available unchanged. Label a copied child “Requires parent views” because a document renderer will reject it in isolation. In VS Code, reveal the active view's declaration on request. Navigating in a preview never moves the editor cursor by itself.

Show the full view path beside the SVG export choice. Export just that diagram using the normal step and theme rules. Preserve the active path across verified edits in the same document. On a label change, regenerate the outline. If the view disappears, select the nearest surviving ancestor. If the root disappears, remove its navigator. On uncertain identity reset to the new root. Keep stale exports disabled and point broken references back to their original lines.

## Host behavior

Following a task from a plan adds one browser history entry without changing the address. Back returns to the task. To leave history to the host, set `data-relay-history="off"` on an element around the plan before mounting it. The VS Code preview sets it on `<main>`. Readers can still return with the button above the diagram.

| Destination | What to expect | Plan |
| --- | --- | --- |
| Relay reader and Playground | Plain diagrams of [every type Relay draws](Language.md) render automatically. Marked stories render with controls. | [06a](Plans/03-motion/apps/06a-reader.md) and [06b](Plans/03-motion/apps/06b-playground.md) |
| VS Code or Cursor with Relay | **Relay: Open Side Preview** renders the same types and marked stories. Standard preview keeps its existing handlers. | [06c](Plans/03-motion/apps/06c-vscode.md) |
| JS and remark sites | Author-controlled build emits SVG and text. Host mounts optional playback. Marker-only by default. `plain: true` includes ordinary diagrams. `plain: 'warn'` also treats their errors as warnings. `colors` sets the palette. | [06](Plans/03-motion/06-publishing.md) |
| [GitHub](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) and [Obsidian without Relay](https://obsidian.md/help/advanced-syntax) | A compatible Mermaid version can show the underlying diagram. The comments alone do not install Relay. Offer an exported still, explanation and a link to an interactive page the author controls. | Verify and document in [08](Plans/04-release/08-package-and-handoff.md) |
| Obsidian Reading View, then [VitePress](https://vitepress.dev/guide/markdown) | Candidates for native integration after v1. Test plugin coexistence and build output before announcing support. | [09](Plans/04-release/09-other-hosts.md) |

## Walkthrough for acceptance

Use [the mixed Markdown document](Examples/relay-walkthrough.md) unchanged across all supported hosts. Then paste the Foreman story from [Scenarios](Scenarios.md), select `held` and export it. Copy the Markdown into VS Code, run **Relay: Open Side Preview**, change a worker name, save, reopen that file in Read and build it with remark. The pending question, two active peers, selected export and ordered text must agree across hosts. Only the source persists across applications. On reopening, the authored poster wins.

Repeat with a nonposter outcome. Select Foreman `resume`, continue playback and export the selection. Check the resumed worker, both answer hops and the renamed label in the SVG and description. Reopening the source restores `held`. In Shop keep the cursor at the root while selecting `attempt` in Retries. A preview export must show Retries and the worker’s attempt, while an editor export explicitly targets Shop. Confirm the destination and reject stale saves after an intervening edit. Verify that a detached child yields `E_REFERENCE` in a document and Copy system reopens with all four views.

[Quality-bar.md](Quality-bar.md) applies inside every host. A narrow editor pane, a mobile browser and an article column each count as real diagram surfaces.
