---
paths:
  - "src/**"
---

# Library code

- Find the module that owns the job in the map in `AGENTS.md`. If a file needs "and" to describe it, split it.
- `player/`, `explorer/` and `payload/` run on a reader's page, so the compiler, ELK and Markdown parsers stay out of their bundles.
- `scripts/bundles.mjs` lists every entry and what it may import. Add a new entry there.
- Published data is version 1 and strict. To add a field, change the encoder, the validator and the reader of it together, and leave it out when it's empty so existing documents publish the same bytes.
- Compile errors name the exact token. Keep ranges from the scanner instead of searching the source again, and map them through `block.locate`.
- Layout must give the same result every time for the same source and width. Text is measured from `layout/advances.json`, never from the machine's fonts.
- Don't change how a drawing is laid out as a side effect of other work. Compare geometry before and after.
- Every export has a one-sentence doc comment. Inside a function, comment only what the code can't say.
- The root has no formatter config: no semicolons, single quotes, lines up to about 110. Running Prettier with its defaults rewrites the whole file. `apps/landing` has its own formatter.
