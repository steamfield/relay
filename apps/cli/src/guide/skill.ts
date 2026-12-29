/** The skill that tells an agent with a shell when to use the command, and how. */

export const skillText = `---
name: relay
description: Draw and fix system diagrams in Markdown with Relay. Use when asked to draw, explain or document how a system, service, flow or architecture works, to put a pie chart, XY chart, mindmap, timeline or Git graph in Markdown, or to edit a mermaid fence that has %%@ lines.
---

# Draw with Relay

Relay turns a Mermaid fence in a Markdown file into a finished diagram. It can play a story step by step, and a part can open to show what's inside it.

Before writing the first diagram in a session, run \`npx -y @steamfield/relay guide\`. For more than about ten parts, run \`npx -y @steamfield/relay guide systems\` too.

Pick the type by the question it answers. The guide shows how to write each.

- What are the parts, and how do they connect? A flowchart. Who says what, in order? A sequence.
- How much? Use a chart instead of a flowchart when the answer is numbers: a pie chart for shares of a whole, an XY chart for amounts side by side or over time. Don't make up the numbers.
- What belongs under one topic? A mindmap. What happened in each period? A timeline. How do branches split and merge? A Git graph.
- When is the work planned, and what does it change? A Gantt chart.

A chart, mindmap, timeline or Git graph has no steps. It can go inside a part, and nothing opens inside it.

1. Write the fences in the Markdown file. Add \`%%@relay 1\` only for steps, names and other \`%%@\` lines.
2. Run \`npx -y @steamfield/relay check <file>\`. Fix every error and warning in the diagrams you wrote or changed, then run it again.
3. Run \`npx -y @steamfield/relay sheet <file> --out <temporary folder> --png\` and look at the pictures of the views you changed. Fix what's hard to read.
4. Say what you drew. Offer a link, and make one with \`npx -y @steamfield/relay link <file>\` only if the person says yes. Add \`--view <path>\` and \`--step <id>\` to open it where you mean, and say what it reports it left out. Anyone with the link can read the diagrams and any \`%%\` comments inside them.

- Use names that someone outside the team would know.
- To fix a warning, shorten names or move parts inside another part. Don't change the direction or drop parts that were asked for.
- When a flowchart has more than about ten parts, split it with \`npx -y @steamfield/relay extract <file> <view> --parts a,b,c --id <new-id> --label "<name>"\`. Choose parts that do one job together. It keeps every link and lists the ones that now cross.
- To explain what one part does, run \`npx -y @steamfield/relay add <file> <path.to.part> --type sequence\` and replace its words. The types are flowchart, sequence, state, er and class.
- Write links in reading order: who sets things off, the main path, then failures and replies. Label a link when its reason isn't obvious.
- To change a part's ID, use \`npx -y @steamfield/relay rename\`. Don't edit it by hand.
- If pictures fail because a sandbox blocks the browser, ask to run that command outside it, or say that you haven't seen the drawing.
`;
