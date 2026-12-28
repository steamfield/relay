# Preview in VS Code and Cursor

Watch a Mermaid drawing beside your Markdown while you or a coding agent edit the file.

## Preview a file

[Build and install the extension](#build-and-install-it) first. It isn't in a store yet.

Open a Markdown file. In the editor title bar, click the square with a pink square behind it, next to VS Code's own preview button. You can also run **Relay: Open Side Preview** from the Command Palette. In Explorer, right-click a Markdown file and choose **Relay** > **Open Side Preview**. You can do this without opening a text editor. This works even when you're looking at the file in Cursor's own editor or VS Code's Markdown preview.

The drawing follows unsaved edits. Open a part or play a step, then switch to code, a terminal or chat. The preview stays on that view and step. Focus another Markdown file to switch the preview to it.

You can close the Markdown tab and keep watching an agent work. The preview follows the file on disk. If the file disappears, the last drawing stays and the preview says “The file was deleted. Waiting for it to return.” When the file comes back, Relay draws it again. Closing an untitled tab leaves the last drawing with no file to follow. **Reveal source** reopens the file in its last column, or beside the preview if it had none.

Relay draws ordinary Mermaid with or without `%%@relay 1`. A type it doesn't draw, such as `journey`, appears as source.

## Use VS Code's own preview

Relay also draws the diagrams in VS Code's own Markdown preview. Open it with **Markdown: Open Preview to the Side**, or press Cmd-Shift-V on a Mac and Ctrl-Shift-V elsewhere. You read the whole document there, and you can play steps and open parts. Edit the file, and each diagram stays on the step you left it on.

VS Code still draws types Relay doesn't, such as `journey`, and any diagram without a `%%@` line that Relay can't read. To have VS Code draw them all, turn off `relay.markdownPreview.enabled` in your settings.

Relay's side preview does more: it keeps following a file after you close its tab, and it can export an SVG and take you to a diagram's source.

## Write and fix a diagram

Relay highlights Mermaid and `%%@` lines. In a `mermaid` fence, type `%%@` to see commands for that diagram. Relay suggests arguments such as part IDs. Hover over a command to see how to write it and what it does.

In Markdown, run **Snippets: Insert Snippet** and choose a Relay example. The prefixes are `relay-flow` for a flowchart with steps, `relay-sequence` for an exchange and `relay-inside` for a diagram inside a part.

If you don't have a diagram yet, **Relay: Insert Relay Diagram** adds this one at the cursor:

```mermaid
flowchart LR
  app[App] --> worker[Worker]
  %%@relay 1
  %%@step start "The worker receives a job"
  %%@send app -> worker "Start"
  %%@state worker running
```

Change `Worker` to `Printer`, and the drawing changes with it. Rename `worker` in the last line only, and you get an error there that names the parts you can use.

Open **Problems** to see errors and warnings in every open Markdown file, even with the preview closed. Select a problem to jump to its line. When Relay can verify a replacement, use **Quick Fix** to review and apply it.

## See every diagram at once

Choose **Show All Views** from the **…** menu in the editor title bar or run **Relay: Show All Views** from the Command Palette. In Explorer, right-click the file and choose **Relay** > **Show All Views**. It draws every diagram in the file on one page, with its size and anything to fix. If your site's column is narrower than 1088 pixels, set `relay.columnWidth` to its width, and Relay draws and warns for that.

## Rename a part

Put the cursor on the ID of a part or a task and press F2. **Rename Symbol** changes it everywhere it appears, connected diagrams included.

## Save an SVG

**Relay: Export Diagram as SVG** saves the diagram under the cursor. **Export SVG** in the panel saves the view on screen. Check the selected step before saving. Playback alone never changes the selection.

## Pick a theme

Set `relay.theme` in your settings to change how diagrams look. For example, this draws them as building blocks:

```json
"relay.theme": "blocks"
```

| Theme | What it looks like |
| --- | --- |
| `switchboard` | Relay's own look, with thin outlines and flat color printed slightly beside them. You get this one if you don't set a theme |
| `press` | A graphic in a newspaper, with heavy lines, colors made of dots, and serif letters |
| `blueprint` | An architect's drawing, with thin double outlines on squared paper |
| `transit` | A metro map, with thick links, round corners, and outlines in color |
| `blocks` | Building blocks, with a darker side |

Both previews, **Show All Views** and exported SVGs use the theme. The setting is only for your editor, so [set the theme on your site](themes.md#where-to-pass-it) too.

To change one of these, set an object such as `{ "from": "blocks", "corners": "soft" }`. [Make your own](themes.md#make-your-own) lists the fields.

Press and Blocks have their own fonts, which come with the extension. An exported SVG only names the font. Where it isn't installed, the text appears in the system's font.

## Use your colors

Set `relay.colors` in your settings to draw in [your team's colors](colors.md). They replace the theme's colors, and the theme keeps its own for any role you leave out.

If Relay can't use the theme or the colors, the side preview says what to fix. Relay then draws without that setting and still uses the other one.

## Build and install it

You need Node 24, `git`, `zip`, and VS Code desktop 1.128.0 or newer, or a compatible version of Cursor.

```sh
git clone https://github.com/steamfield/relay.git
cd relay
npm ci
npm run build
node apps/vscode/build.mjs
code --install-extension .qa/relay-diagrams-0.2.0.vsix
```

The build prints the path to `.qa/relay-diagrams-0.2.0.vsix`. The last command installs it in VS Code. In Cursor, skip that command. Open the Command Palette, run **Extensions: Install from VSIX...** and choose the same file. This also works in VS Code if your shell doesn't know `code`.

To update, pull and run the last four commands again. To remove it in Cursor, choose Uninstall on Relay Diagrams in Extensions. In VS Code, run the following command.

```sh
code --uninstall-extension steamfield.relay-diagrams
```

VS Code for the Web and virtual workspaces aren't supported.
