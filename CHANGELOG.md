# Changelog

## 0.2.0

- Breaking: what picks light or dark is now called `mode`. The option `theme` is `mode`, `relay sheet --theme` is `--mode`, the attribute `data-theme` on figures and articles is `data-mode`, and the stylesheet `@steamfield/relay/theme.css` is `@steamfield/relay/tailwind.css`. The old names no longer pick light or dark. `theme` and `--theme` now pick a look, and `theme: 'dark'` is an error that says to use `mode`.
- Pick a look for your diagrams with `theme`. Switchboard is the one Relay had, and still the default. Press looks like a newspaper graphic, Blueprint like a drafting sheet, Transit like a metro map and Blocks like building blocks. No theme moves a part or changes what a drawing says. It works in the remark plugin, the reader and the render functions, with `--theme` in `relay sheet` and `relay preview`, in the MCP server's picture tool, in Playground and as `relay.theme` in VS Code.
- Make a theme of your own from one of the five: `theme: { from: 'press', corners: 'small' }`. You can change its corners, outlines, links, font and colors. A `colors` option still wins over the theme's colors. The command and the MCP server take only names.
- Press uses the font Bitter and Blocks uses Rubik. To load them, import `@steamfield/relay/fonts/bitter.css` or `@steamfield/relay/fonts/rubik.css`. If your site has a content security policy, it needs `font-src 'self'`, or the origin you serve the fonts from. Without the font, the text is in the system font and still fits.
- If you mount figures yourself, await `loadPlayers` first, also for flowcharts: it loads what draws a theme. Without it, a story in a theme other than Switchboard stays a still.
- Check ordinary Mermaid without adding a marker. The command and MCP tools report problems in those fences as warnings. Check files, folders and quoted patterns together. Use `--strict` to fail on warnings.
- Preview Markdown in a local browser, follow changes on disk and save edits back to the file. If both copies change, choose which to keep.
- In VS Code and Cursor, open a preview from Explorer and keep watching the drawing after you close the tab. Problems and quick fixes work without a preview. The editor highlights Mermaid, suggests and explains commands, and offers three snippets.
- Relay also draws and plays the diagrams in VS Code's own Markdown preview. Types it doesn't draw stay with VS Code. Turn it off with `relay.markdownPreview.enabled`.
- Flowchart part names and sequence messages can have 300 characters. Relay keeps the words inside formatting tags and shows placeholders like `<JWT>`.
- Relay now draws pies, XY charts, mindmaps, timelines and Git graphs itself. Published pages need no Mermaid download. ER diagrams highlight key fields.
- Split a crowded flowchart with `relay extract`: it moves parts into a diagram of their own, keeps every link and lists the ones that now cross. `relay add` puts a small diagram inside a part. The MCP server has both as `extract_parts` and `add_diagram_inside`, and the author entry as `extractParts`, `addInside` and `relabelPart`.
- **Edit parts** in Playground and `relay preview` renames a part, puts a diagram inside it and moves parts out, without the syntax.
- Follow connections in a flowchart that has no story: select a part and the rest fades, with its links listed by name.
- A flowchart with links in a circle starts at the part that sets things off, or the one you named first.
- A link to Playground can open on a view and a step, with `--view` and `--step`. `relay link`, `relay check` and the MCP tools list every diagram they leave out, with its line and the reason.
- Following a task from a plan now makes the diagram it leads to the one that Playground edits and exports.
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
