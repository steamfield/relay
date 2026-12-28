# Relay Diagrams for VS Code and Cursor

Open a Markdown file and run **Relay: Open Side Preview** from the Command Palette. In Explorer, right-click a Markdown file and choose **Relay**, then **Open Side Preview** or **Show All Views**. In the editor title bar, the square with a pink square behind it opens the side preview. It sits next to VS Code's own preview button. **Show All Views** is in the **…** menu. The preview follows unsaved edits and switches when you focus another Markdown file. Other tabs leave the view and step alone. Close the Markdown tab and the drawing still follows changes on disk. If the file disappears, the drawing stays and the preview says “The file was deleted. Waiting for it to return.” **Reveal source** opens the file again. Relay also draws the diagrams in VS Code's own Markdown preview, which **Markdown: Open Preview to the Side** opens. Turn off `relay.markdownPreview.enabled` to have VS Code draw them instead.

The side preview draws Mermaid flowcharts, sequences, state diagrams, entity relationship (ER) diagrams, class diagrams and Gantt charts locally. It also draws pie charts, XY charts, mindmaps, timelines and Git graphs. Open **See the numbers** below a pie or XY chart to read the values in a table.

Run **Relay: Insert Relay Diagram** to insert a working example. The editor highlights Mermaid, suggests commands and arguments after `%%@` and explains commands on hover. Try the `relay-flow`, `relay-sequence` and `relay-inside` snippets. Problems lists errors and warnings for every open Markdown file even without a preview. Select a problem to reveal its source. A lightbulb offers a replacement when Relay can verify a single-token change. You still choose whether to apply it. Undo works normally.

Run **Relay: Show All Views** to see every diagram in the file on one page, with anything to fix listed above the drawings. Set `relay.columnWidth` to the width of your site's column, and Relay draws for it and warns when a drawing doesn't fit. Set `relay.colors` to draw in your own colors, such as `{ "light": { "store": "#ffd6a5" }, "dark": { "store": "#5c3b16" } }`. If a color can't be read, the panel says so and uses Relay's colors.

Set `relay.theme` to `switchboard` (the default), `press`, `blueprint`, `transit` or `blocks`. To make your own, start with one of those names in `from`. For example, in your settings file you can give Press smaller corners and a different font and change the color of stores.

```json
{
  "relay.theme": {
    "from": "press",
    "corners": "small",
    "font": "rubik",
    "colors": { "light": { "store": "#ffd6a5" }, "dark": { "store": "#5c3b16" } }
  }
}
```

You can also change `line` and `links`. The print and paper pattern come from `from`. The previews include Bitter and Rubik. An exported SVG names the font, so the page that shows it needs to load it. Each color in `relay.colors` overrides the same color in the theme.

Press F2 on a task's ID to rename the task throughout the Gantt chart. On a part's ID, F2 renames the part in the diagram, in diagrams inside other parts and in any plan that mentions it.

Use **Export SVG** in the panel to save the displayed view. From a Markdown editor, **Relay: Export Diagram as SVG** instead uses the fence under the cursor. Check the target and settled step before saving. Playing the animation does not change an explicit selection. The resulting file is a standalone SVG.

This local build targets VS Code desktop 1.128.0 or later. In a compatible version of Cursor, run **Extensions: Install from VSIX...** and choose the built file. It bundles the reader and compiler. No workspace dependency, remote rendering service or workspace trust is required. Reloading the editor discards view history.
