/** What to do, in order. It comes before the author guide, which says how to write each part. */

export const loop = `# Draw a diagram with Relay

1. Write the diagram as a \`mermaid\` fence in a Markdown file. Add \`%%@relay 1\` only for steps, names and other \`%%@\` lines.
2. Run \`npx -y @steamfield/relay check <file>\`. It lists every diagram with its size, then what's wrong.
   Add \`--width <px>\` when you know how wide the page's column is.
   Fix every error and warning in the diagrams you wrote or changed, then run it again.
3. Run \`npx -y @steamfield/relay sheet <file> --out <temporary folder> --png\` and look at the pictures. Fix
   what's hard to read, and any name that someone outside the team wouldn't know.

To save space, shorten names or move parts inside another part. Don't drop parts that were asked for.
When a flowchart has more than about ten parts, move the ones that do one job together into a diagram of their own:
\`npx -y @steamfield/relay extract <file> <view> --parts a,b,c --id <new-id> --label "<name>"\`. It keeps every link and
says which ones now cross. To explain one part, run \`npx -y @steamfield/relay add <file> <path.to.part> --type sequence\`.
Start with the part that sets things off, follow the main path, then write failures and replies.
To change a part's ID, run \`npx -y @steamfield/relay rename <file> <path.to.part> <new-id>\`.

The guide to writing one follows.`;
