---
paths:
  - "Examples/**"
  - "apps/landing/src/diagrams/**"
  - "docs/**"
  - "Plans/**"
  - "RFCs/**"
---

# Diagrams in Markdown

Read [docs/author-guide.md](../../docs/author-guide.md) for the syntax. For a system with more than one view, read [docs/large-systems.md](../../docs/large-systems.md) too.

You can't see what Relay drew, so ask it:

1. Write the fences.
2. `npm run diagrams -- <file.md> --width <column>`. The landing page's column for its large system is 1020.
3. Fix each warning. `W_FOLD` means a left-to-right drawing turned into a column. Shorten the names it lists or take out a step.
4. Add `--out <folder>` and look at the pictures of the views you changed.

Pick the type by the question it answers. Any type can go inside a part of the first six:

| Question | Type | Plays steps |
| --- | --- | --- |
| What are the parts, and how do they connect? | Flowchart | Yes, with `%%@send` |
| Who says what, in order? | Sequence | Yes, its messages |
| What stages does one thing go through? | State | Yes, with `%%@send` along an arrow |
| What does the system keep? | ER | No |
| How does the code fit together? | Class | No |
| What happens when, and what does it change? | Gantt | No |
| How is a whole divided? | Pie | No |
| How much, over time or side by side? | XY chart | No |
| What belongs under one topic? | Mindmap | No |
| What happened in each period? | Timeline | No |
| How do branches split and merge? | Git graph | No |

Start with a flowchart that everyone can read. Put an ER or class diagram inside a part, because its field and method names are for people who work on the system. Use a chart only when the answer is numbers. Between a flowchart and a sequence, a neighbor's ID means the same part. Between other different types it doesn't, so write `%%@same`. A Gantt chart shares no parts with any view: use `%%@changes`.

When a document has both a plan and a system, suggest a `%%@changes` line for each task that changes a part of it. The task needs an ID, and both diagrams need a `%%@view`. Point at the deepest part that says enough.

Keep the outermost view to about ten parts and put detail inside them. Write names a non-engineer knows. The `kind` of a part sets its color and its line in the legend, so an agent or a service isn't a `worker` unless it does background work. In a waiting reason, name what the part waits for: `waiting "For the bank's answer"`. An author's color needs a `%%@legend` line. In a sequence `#` starts a comment, so `box` and `rect` need a color name. In a state diagram `;` ends the text after a colon.
