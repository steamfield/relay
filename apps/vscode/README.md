# Relay Diagrams for VS Code

Open a Markdown file and run **Relay: Open Side Preview** from the Command Palette. The panel follows your active Markdown buffer, including unsaved edits. Use **Markdown: Open Preview to the Side** for VS Code's standard Markdown viewer. Relay leaves that viewer unchanged.

The side preview draws Mermaid flowcharts, sequences, state diagrams, entity relationship (ER) diagrams, class diagrams and Gantt charts locally. It also draws pie charts, XY charts, mindmaps, timelines and Git graphs. Open **See the numbers** below a pie or XY chart to read the values in a table.

Run **Relay: Insert Relay Diagram** to insert a working example. Select a problem to reveal its source. A lightbulb offers a replacement when Relay can verify a single-token change. You still choose whether to apply it. Undo works normally.

Run **Relay: Show All Views** to see every diagram in the file on one page, with anything to fix listed above the drawings. Set `relay.columnWidth` to the width of your site's column, and Relay draws for it and warns when a drawing doesn't fit. Set `relay.colors` to draw in your own colors, such as `{ "light": { "store": "#ffd6a5" }, "dark": { "store": "#5c3b16" } }`. If a color can't be read, the panel says so and uses Relay's colors.

Press F2 on a task's ID to rename the task throughout the Gantt chart. On a part's ID, F2 renames the part in the diagram, in diagrams inside other parts and in any plan that mentions it.

Use **Export SVG** in the panel to save the displayed view. From a Markdown editor, **Relay: Export Diagram as SVG** instead uses the fence under the cursor. Check the target and settled step before saving. Playing the animation does not change an explicit selection. The resulting file is a standalone SVG.

This local build targets VS Code desktop 1.128.0 or later. It bundles the reader and compiler. No workspace dependency, remote rendering service or workspace trust is required. Reloading the editor discards view history.
