# Changelog

## 0.2.0

- Breaking: what picks light or dark is now called `mode`. The option `theme` is `mode`, `relay sheet --theme` is `--mode`, the attribute `data-theme` on figures and articles is `data-mode`, and the stylesheet `@steamfield/relay/theme.css` is `@steamfield/relay/tailwind.css`. The old names no longer work.
- Check ordinary Mermaid without adding a marker. The command and MCP tools report problems in those fences as warnings. Check files, folders and quoted patterns together. Use `--strict` to fail on warnings.
- Preview Markdown in a local browser, follow changes on disk and save edits back to the file. If both copies change, choose which to keep.
- In VS Code and Cursor, open a preview from Explorer and keep watching the drawing after you close the tab. Problems and quick fixes work without a preview. The editor highlights Mermaid, suggests and explains commands, and offers three snippets.
- Relay also draws and plays the diagrams in VS Code's own Markdown preview. Types it doesn't draw stay with VS Code. Turn it off with `relay.markdownPreview.enabled`.
- Flowchart part names and sequence messages can have 300 characters. Relay keeps the words inside formatting tags and shows placeholders like `<JWT>`.
- Relay now draws pies, XY charts, mindmaps, timelines and Git graphs itself. Published pages need no Mermaid download. ER diagrams highlight key fields.
- In Playground, hide the source, zoom and pan, switch between desktop and phone layouts and download either size or both.

## 0.1.0

The first public release. Relay draws the Mermaid diagrams in a Markdown file so that they look finished without styling.

- Flowcharts, sequence, state, ER and class diagrams, Gantt charts, pie charts, XY charts, mindmaps, timelines and Git graphs, all drawn by Relay.
- Stories. Comments in the diagram's source (`%%@step`, `%%@send`, `%%@state`) play what happens, step by step. Without JavaScript, a reader sees the drawing and the steps as text.
- Diagrams inside diagrams. A part can open to show a diagram of its own, and a task in a Gantt chart can lead to the parts it changes.
- Your own colors, for one diagram or for a whole team, with a legend.
- Several places to use it: a remark plugin for a Markdown build, a reader to embed in a page, and functions that return SVG or HTML in Node.
- The `relay` command. It checks a file and says what to fix, writes a page with a picture of every diagram, renames a part everywhere, and makes a link to Playground.
- A skill and an MCP server, so that a coding agent can write diagrams and check them.

You need Node 24 or newer.
