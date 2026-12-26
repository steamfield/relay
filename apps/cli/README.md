# The relay command

`relay` checks ordinary Mermaid in Markdown files, folders and quoted patterns, previews local edits and renames parts, for people and for coding agents. It ships inside the `@steamfield/relay` package as `dist/cli/relay.js`. The commands, output, exit codes and errors are described in [the command guide](../../docs/command.md).

`src/mcp/` is the MCP server. It doesn't use Effect, so a hosted server can reuse it: `core/mcp.ts` gives it Chrome, the guide and a log.

It's its own npm project so that Effect stays out of the library's dependencies.

| Command | What it does |
| --- | --- |
| `npm ci` | Install. Run the root's `npm ci` and `npm run build` first |
| `npm run build` | Bundle the command into `../../dist/cli/` |
| `npm test -- <file>` | The real parser on real files, in one process |
| `npm run e2e` | The built command as its own process |
| `npm run verify` | Lint, types, tests, build and `e2e` |

`src/preview/` serves the page built from `apps/web/preview/`, watches the selected files and checks revisions before saving. `src/services/output.ts` is the only one that prints. Each file in `src/commands/` holds flags and help, and calls one program in `src/core/`. A command never looks at a diagram's type: it prints what `@steamfield/relay/author` returns.
