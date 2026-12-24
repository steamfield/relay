# Changelog

## 0.1.0

The first public release. Relay draws the Mermaid diagrams in a Markdown file so that they look finished without styling.

- Flowcharts, sequence, state, ER and class diagrams and Gantt charts, drawn by Relay. Pie charts, XY charts, mindmaps, timelines and Git graphs, drawn by Mermaid in Relay's colors.
- Stories. Comments in the diagram's source (`%%@step`, `%%@send`, `%%@state`) play what happens, step by step. Without JavaScript, a reader sees the drawing and the steps as text.
- Diagrams inside diagrams. A part can open to show a diagram of its own, and a task in a Gantt chart can lead to the parts it changes.
- Your own colors, for one diagram or for a whole team, with a legend.
- Several places to use it: a remark plugin for a Markdown build, a reader to embed in a page, and functions that return SVG or HTML in Node.
- The `relay` command. It checks a file and says what to fix, writes a page with a picture of every diagram, renames a part everywhere, and makes a link to Playground.
- A skill and an MCP server, so that a coding agent can write diagrams and check them.

You need Node 24 or newer.
