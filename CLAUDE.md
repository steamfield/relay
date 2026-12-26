@AGENTS.md

## Claude Code

`AGENTS.md`, imported above, is the project's instruction file for every coding agent. Put project knowledge there. This section is only for Claude Code.

- `.claude/rules/` holds guidance for one area each. A rule loads when you work on a file its `paths` match.
- `.claude/settings.json` allows the build, `rr` and read-only git commands, and denies the ones that lose work.
- Personal settings go in `.claude/settings.local.json`, which git ignores.
