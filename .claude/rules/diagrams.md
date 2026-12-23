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

Use a flowchart for what the parts are and a sequence for who says what, in order. A sequence can go inside a part.

Keep the outermost view to about ten parts and put detail inside them. Write names a non-engineer knows. The `kind` of a part sets its color and its line in the legend, so an agent or a service isn't a `worker` unless it does background work. In a waiting reason, name what the part waits for: `waiting "For the bank's answer"`. An author's color needs a `%%@legend` line. In a sequence `#` starts a comment, so `box` and `rect` need a color name.
