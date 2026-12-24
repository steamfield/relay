/** What to do, in order. It comes before the author guide, which says how to write each part. */

export const loop = `# Draw a diagram with Relay

1. Write the diagram as a \`mermaid\` fence in a Markdown file, with \`%%@relay 1\` in it.
2. Run \`npx relay-diagrams check <file>\`. It lists every diagram with its size, then what's wrong.
   Add \`--width <px>\` when you know how wide the page's column is.
3. Fix every error and warning, then run it again until it finds nothing.
4. Read the names once more as someone outside the team. Change the ones they wouldn't know.

To save space, shorten names or move parts inside another part. Don't drop parts that were asked for.

The guide to writing one follows.`;
