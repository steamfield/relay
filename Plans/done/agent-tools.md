# Plan: Agent tools

Skill: deliver. Profile: deliver. On resume, re-read shared/lane-dag.md before anything else.
plan_graph: /Users/riley/.claude/plugins/cache/claude-essentials/ce/6.3.2/shared/scripts/plan_graph.py
Started: 2026-12-23. Timebox: none. Landing branch: deliver/relay-cli.
Gate: `npm run verify && npm --prefix apps/cli run verify` (about 150s, plus the landing gate when phase 3 touches Playground: `npm run build:web && npm --prefix apps/landing run verify`). Filtered tests: `npm --prefix apps/cli test -- <file>` for the command, `npm run build && node --test tests/<file>.test.mjs` for the library. Typecheck: `npm run check && npm --prefix apps/cli run typecheck`.
Runner: plain commands.
Worktree setup: `npm ci --prefer-offline && npm --prefix apps/cli ci --prefer-offline && npm run build`. Skip the second part until `apps/cli/` exists.

**Status:** done, merged to local `main` 23 December 2026. Someone still has to open the shop's link from Slack, Gmail, Claude and ChatGPT, and try the server in Claude Desktop. Reviewed against the code, and the risky parts were tried (see [What was tried](#what-was-tried)). It comes after the six diagram types in [RFC 032](../../RFCs/032-mermaid.md) by choice, and doesn't need them.

## Start here

This plan is written for someone who hasn't seen the project.

1. Read `AGENTS.md`, this file, and [RFC 031](../../RFCs/031-authoring.md), which explains the functions these tools call. Read `src/author/`; it's small.
2. Run `ce:deliver` on this file. It's already in the shape that skill wants. Cut `deliver/relay-cli` from `main`.
3. Do [Check the ground](#check-the-ground) before the scaffold, because the diagram types may have landed since this was written.
4. Load `ce:effect` before writing Effect code, and `ce:writing-tests` before tests.

Two folders outside this repository are examples to read. Don't edit either one.

- `~/Projects/claude-codex` is foreman, a command built the same way. The files worth reading are `src/main.ts`, `src/errors.ts`, `src/services/output.ts`, `src/commands/skill.ts`, `src/core/skill.ts`, `src/guide/skill.ts` and `tests/`.
- `stacks new typescript-cli <empty folder> --sandbox --offline --no-telemetry` writes the starter that foreman's structure comes from. `typescript-mcp` is the one for phase 5. Write both to a temporary folder and copy what [the layout](#contracts) lists.

The local branch `park/relay-cli` has an older hand-written `relay check`. Read `src/cli/*.ts` and `tests/cli.test.mjs` there with `git show park/relay-cli:<path>`. **Never merge it:** it conflicts with `main` in seven files, and its library changes are already on `main` in a newer form. Delete the branch when phase 1 is on `main`.

**Riley decides these.** Stop and ask; don't work around them: publishing anything, the project's name or domain, and the 40-run comparison in [the briefs](agent-tools-briefs.md). Everything else here is decided. Riley approved merging to local `main` once a run is reviewed and its gates pass.

## TL;DR

People who want a Relay diagram mostly ask an agent for one, and their agent doesn't have this repository. We give the agent a `relay` command to write, check, see and fix a diagram, and give the person a link that opens the result in Playground. A skill tells agents with a shell when to use the command. An MCP server gives the same tools to apps whose agent has no shell. It runs on the person's own computer. A hosted one waits for a domain and has [its own plan](../agent-tools-hosted.md).

## Problem

### Who

| Person | Their agent | What they have today |
| --- | --- | --- |
| A developer documenting a system in a repository | Claude Code, Codex or Cursor, with a shell | A Markdown file their agent wrote blind |
| Someone explaining a system in a chat, a doc or a deck | A chat app with no shell or files | Nothing. They paste source into Playground by hand |

### What

An agent struggles to draw a good diagram because it can't see what Relay drew, so the person becomes its eyes: open the preview, describe what's wrong, ask again. Someone without an editor extension can't open the result at all.

### Evidence

One case is well documented and it's our own. An agent wrote the landing page's 15-view shop. All 15 views compiled on the first try, and then it took four throwaway scripts to learn that seven had folded into narrow columns ([RFC 031](../../RFCs/031-authoring.md#the-problem)). We have no evidence from outside users, because nothing is published. The first evidence comes from our own trials in each phase. Keep them apart from the pilot in [RFC 026](../../RFCs/026-pilot.md): its authors do timed tasks unaided on a frozen build, and an agent doing the typing would spoil the result.

### Why now

RFC 031 turned the checks into plain functions from Markdown to a result. Before that, a command or a server would have needed its own copy.

## Jobs to be done

When I ask my agent to explain a system, I want it to hand me a diagram that's already readable, so I can put it in front of someone without fixing it myself.

When my agent gives me a diagram, I want to open it with one click, so I can explore it, change a word and share it.

## What it looks like

Open this file in Relay's reader to play the story and look inside Command and MCP server. GitHub shows three separate Mermaid charts.

```mermaid
flowchart LR
  person[Person] --> shell[Coding agent]
  person --> chat[Chat agent]
  shell --> cli[Command]
  chat --> mcp[MCP server]
  cli --> tools[Author tools]
  mcp --> tools
  cli --> link[Playground link]
  mcp --> link

  %%@relay 1
  %%@view agents "Agent tools"
  %%@summary "An agent with a shell uses the command. A chat agent uses the MCP server. Both call the same author tools and give the person a Playground link."
  %%@kind person client
  %%@kind mcp gateway
  %%@subtitle person "Asks for a diagram"
  %%@subtitle shell "Edits your file"
  %%@subtitle chat "No shell or files"
  %%@subtitle cli "npx relay-diagrams"
  %%@subtitle mcp "On your computer"
  %%@subtitle tools "Check, draw, rename"
  %%@subtitle link "Opens the result"
  %%@poster linked
  %%@step ask "Someone asks their coding agent for a diagram"
  %%@send person -> shell "Draw checkout"
  %%@state shell running "Writing Markdown"
  %%@step check "The agent checks what it wrote"
  %%@send shell -> cli "check"
  %%@then
  %%@send cli -> tools
  %%@then
  %%@send tools -> cli "Folded by 40 px"
  %%@then
  %%@send cli -> shell "Shorten Order API"
  %%@state shell running "Fixing"
  %%@step linked "The person asks to see it, and gets a link"
  %%@send person -> shell "Can I open it?"
  %%@then
  %%@send shell -> cli "link"
  %%@then
  %%@send cli -> link
  %%@state shell done
  %%@state link done "Ready to open"
```

```mermaid
flowchart LR
  shell[Coding agent] --> commands[Commands]
  commands --> core[Programs]
  core --> tools[Author tools]
  core --> files[(Your file)]
  core --> browser[Chrome or Edge]
  core --> output[Output]
  core --> link[Playground link]

  %%@relay 1
  %%@view agents.cli
  %%@summary "Thin commands call programs that do the work. Everything printed goes through one output service, so JSON and exit codes behave the same everywhere."
  %%@kind browser external
  %%@subtitle commands "Flags and help"
  %%@subtitle core "One per command"
  %%@subtitle files "Read, rename"
  %%@subtitle browser "Takes the pictures"
  %%@subtitle output "Text, JSON, exit code"
```

```mermaid
flowchart LR
  chat[Chat agent] --> server[Tool list]
  server --> tools[Author tools]
  server --> painter[Picture maker]
  server --> link[Playground link]

  %%@relay 1
  %%@view agents.mcp
  %%@summary "The app starts the server and talks to it directly. Pictures come from the browser already on the computer."
  %%@subtitle server "Four tools"
  %%@subtitle painter "Chrome or Edge"
```

### With a shell

1. The person says "draw how checkout works in docs/checkout.md".
2. The agent runs `npx relay-diagrams guide`, writes the fences, then runs `check`.
3. `check` lists every view with its size and says what to shorten. The agent fixes it and checks again.
4. `sheet --png` saves a picture per view. The agent looks at the ones it changed.
5. The agent says what it drew and offers a link. If the person wants one, `link` prints it.

### Without a shell

1. The person adds Relay to their chat app: by a command in its settings for now, and by a URL once there's a hosted server. There is no account to make.
2. They ask for a diagram. The agent calls `read_guide`, then `draw_diagram` with Markdown.
3. The reply carries the picture, the findings and a Playground link.
4. The person opens the link, explores, edits, and downloads the Markdown to wherever it will live.

The two things to protect are that it's **obvious** (a new user needs one command or one URL) and **transparent** (every reply says what was drawn and what's wrong with it). Those pull against each other when a file has 30 findings, so text output shows errors first, then the first 20 warnings, and counts the rest. `--json` always has everything.

## What others do

| Product | Approach | Learn from it | Where Relay differs |
| --- | --- | --- | --- |
| [Mermaid's MCP server](https://mermaid.ai/docs/ai/mcp-server) | Hosted at `mcp.mermaid.ai`. One tool validates and renders, and returns a PNG and a playground link. Every call needs a Mermaid account | One call for check plus picture | No account. Findings about layout as well as syntax |
| [Excalidraw's MCP server](https://github.com/excalidraw/excalidraw-mcp) | Hosted. Draws an editable canvas inside the chat with [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) | The person interacts without leaving the chat | The result is text you can commit |
| [Mermaid Live Editor](https://github.com/mermaid-js/mermaid-live-editor) | The link holds the diagram, compressed, after the `#` | People already expect links like this | Whole documents with nested views |
| [foreman](https://foreman.steamfield.io/docs) | A CLI that teaches agents through `guide`, `--help` and an installable skill | The structure of our command | It ships as a compiled program; ours is part of the npm package |

## Spec

In scope: the eight commands below, Playground links, the skill, and an MCP server that runs on the person's computer.

Out of scope, and why:

- Accounts, saved diagrams or short links. Each one means storing people's documents.
- An `edit` command or tool. Agents edit Markdown well already.
- Generating a diagram from code. The agent does that part.
- Standalone binaries, self-update, a config file, a log file, telemetry.
- Uploading to Notion, Confluence or GitHub.
- The hosted server and interactive diagrams in a chat. They have [their own plan](../agent-tools-hosted.md).

### Commands

| Phase | Command | What it does |
| --- | --- | --- |
| 1 | `relay check <file>` | Prints every view with its size, then what to fix. `--width`, `--strict` |
| 1 | `relay guide [topic]` | Prints the author guide, or `systems` for large ones |
| 2 | `relay sheet <file> --out <folder>` | Writes one page with every view. `--png` adds a picture per view. `--width`, `--phone`, `--theme light\|dark` |
| 2 | `relay rename <file> <path.to.part> <new-id>` | Renames a part everywhere it appears. `--line` picks between runs with the same root ID |
| 3 | `relay link <file>` | Prints a Playground link and nothing else |
| 3 | `relay open <file>` | Opens that link in the browser. An agent should use `link` |
| 4 | `relay skill install` | Installs the skill. `--project`, `--force`, `--print` |
| 5 | `relay mcp` | Serves the MCP tools to an app on this computer |

Every command takes `--json` and `--help`; `relay --version` prints the version. `relay` alone prints help to stderr and exits 2. Commands contain no diagram logic and never check a diagram's type: they print what `relay-diagrams/author` returns, so a new diagram type works without changing them.

### Input

- `<file>` is a path, or `-` for stdin. Text from stdin is called `stdin` in the output.
- Files are read as strict UTF-8. A byte order mark and CRLF line endings are kept. Symlinks are followed.
- `--width` is a whole number from 480 to 1088, and 1088 by default.
- An empty document or one over 2 MiB is refused by the library. Pass its message and repair on, and exit 2.

### Output

Results go to stdout. Without `--json`, errors go to stderr as `relay: <what happened> <what to do>` on one line, and stdout stays empty. A warning about a command that worked goes to stderr too.

With `--json`, stdout always holds exactly one JSON object and stderr is empty. It's `{ "ok": true, ... }` with the fields below, or `{ "ok": false, "error": { "code", "message", "repair" } }`. `code` is the tag from the error table, such as `InputError`. When a library diagnostic caused it, `diagnostic` holds that code too, such as `E_CONFLICT`. `ok` says the command ran. A document with errors is still `ok: true` with `valid: false`.

| Command | Fields besides `ok` |
| --- | --- |
| `check` | `file`, and every field of `Summary` from `relay-diagrams/author`, unchanged |
| `sheet` | The same, plus `page` and `pictures`, a list of `{ name, file, width, height }`. `pictures` is empty without `--png` |
| `rename` | `file`, `edits` as `{ line, column, from, to }` in source order. `markdown` too when reading stdin |
| `guide` | `topic`, `text` |
| `link`, `open` | `url`, `length`, `long` |
| `skill install` | `files`, a list of `{ path, action }` where the action is `written` or `unchanged`. With `--print`, `text` and an empty list |

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Done |
| 1 | Something in the document needs fixing: it has errors, it has no Relay diagram, it has warnings and `--strict` was given, or a rename was refused |
| 2 | The command couldn't run: a bad flag or argument, a file it can't read or write, no browser, or a bug in Relay |
| 130 | Interrupted |

As text, `rename` prints `Renamed orders to purchases in 7 places.` and `skill install` prints one line for each file, `Installed <path>` or `Unchanged <path>`.

A closed output pipe (`relay check x.md | head -1`) exits 0 without a message.

### Error model

Each failure is a tagged error in `apps/cli/src/errors.ts`, and one table there maps every tag to its exit code. Library functions return `Result`. Commands turn a failed `Result` into a tagged error and keep its message and repair. Only `main.ts` prints.

| Problem | Tag | What the user sees | Exit |
| --- | --- | --- | --- |
| The file has errors | None, it's a result | Each with `file:line`, a code and a repair | 1 |
| Wrong flag or argument | `Usage` | What was wrong, and `Usage: relay …` for that command | 2 |
| Missing file, folder, no permission, not UTF-8 | `InputError` | `There is no file at x.md. Check the path.` The parked branch has the four sentences | 2 |
| No browser for `--png` | `BrowserMissing` | The page is written. The message names the places it looked and `CHROME_PATH` | 2 |
| The browser quits or hangs for 30 s | `BrowserFailed` | The page is written. The message names the view, how many pictures were saved, and that a sandbox may block it. It says to run the command outside the sandbox or open the page | 2 |
| Rename refused, or no such part | `RenameRefused` | The library's message and repair, after `file:line` when it points at one. The file is untouched | 1 |
| Two runs have that view path | `Ambiguous` | The line each run starts on. `Rerun with --line <n>.` | 2 |
| The file changed while renaming | `InputError` | `x.md changed while Relay was working. Run it again.` The file is untouched | 2 |
| No Playground address | `NoPlayground` | `This build has no Playground address. Set RELAY_PLAYGROUND_URL.` | 2 |
| The browser wouldn't open the link | `OpenFailed` | That it didn't open, and the link | 2 |
| Can't link a document with errors, or with no Relay diagram | `NotLinkable` | `x.md has 2 errors. Run relay check x.md.` or `x.md has no Relay diagram. Add %%@relay 1 to a mermaid fence.` | 1 |
| A different skill is installed | `SkillConflict` | Its path, and to inspect it before using `--force` | 2 |
| Anything unexpected | `Defect` | `Relay hit a bug.` and the error's message. The stack only with `RELAY_DEBUG=1` | 2 |

## What was tried

Prototypes on macOS, 22 December 2026, with Node 24.21. The code was thrown away. Use these results instead of repeating the experiments.

- **An Effect command runs as one Node file.** esbuild bundled a `check` command with `effect` 4.2.1 and `@effect/platform-node` 4.2.1 into 339 KB, with `relay-diagrams/*` left external. Installed at `dist/cli/relay.js`, it found `relay-diagrams/author` in its own package, worked through a symlink like the one npm makes, and set its own exit code. Checking the 15-view shop took 0.9 s.
- **Import `@effect/platform-node/NodeServices`,** not the package root. The root pulls in Redis, `ws` and `undici`.
- **Effect 4.2.1 calls it `Flag.Int`.** There's no `Flag.Integer`. Check names in the installed `.d.ts` files.
- **Chrome over a pipe works.** It took 15 pictures of the shop in 5.8 s, each at exactly its own size, with no port open.
- **Chrome can't start inside Codex's sandbox.** It quits as soon as it's launched. Waiting on the pipe then never ends, so the code has to watch for the process exiting too.
- **An MCP tool can return an image** with `@modelcontextprotocol/server` 2.6.0 over stdio, bundled next to the command.
- **A link round-trips.** The shop is 9,028 bytes and becomes 3,792 characters.
- **Fences can join up by accident.** Two diagrams separated by prose are separate. Remove the prose and they can become one connected set. A `---` line between them keeps them apart.

Not tried: Windows, Linux, Edge, and links pasted into chat apps.

## Contracts

`apps/cli/` is its own npm project with its own lockfile, like the landing page. It depends on `"relay-diagrams": "file:../.."`. Use npm and Node 24. The starter's Bun scripts, git hooks, `.claude/`, config file and log file aren't copied.

    apps/cli/
      package.json            scripts: build, typecheck, lint, test, e2e, verify
      build.mjs               bundles src/bin.ts into ../../dist/cli/, copies the guides beside it,
                              and lists the bundled files in ../../.qa/cli-inputs.json
      biome.json, biome-plugins/boundaries.grit, tsconfig.json, vitest.config.ts
      src/bin.ts              wiring only: Node services, process streams, signals
      src/main.ts             runs one invocation: parse, run, flush, exit code
      src/cli.ts              the command tree
      src/errors.ts           tagged errors and the exit code table
      src/runtime.ts          layers
      src/config.ts           the only reader of environment variables
      src/services/output.ts  the only writer of stdout and stderr
      src/services/host.ts    version, platform, folder that holds the guides
      src/services/source.ts  reads a file or stdin, writes a file safely
      src/commands/*.ts       flags, help, and one call into core/
      src/core/*.ts           one program per command
      src/platform/chrome.ts  finds and drives the browser; plain promises, no Effect
      src/platform/opener.ts  opens a URL in the default browser
      src/guide/              loop.ts, topics.ts, skill.ts
      src/mcp/                phase 5
      tests/*.test.ts         the real parser on real files, in this process
      e2e/command.test.ts     the built command as its own process

`package.json` at the root gets `"bin": { "relay": "dist/cli/relay.js" }`. With one entry, `npx relay-diagrams check x.md` runs it. It also gets `"build:cli": "npm run build && node apps/cli/build.mjs"`, and `npm test` builds the command before running tests, because the packaging tests pack `dist/`.

`apps/cli` scripts: `build` is `node build.mjs`; `test` is `vitest run --dir tests`; `e2e` is `vitest run --dir e2e`, so a file name after `--` picks one file; `lint` is `biome check .`; `verify` runs lint, typecheck, test, build and e2e in that order.

Environment variables: `CHROME_PATH`, `RELAY_PLAYGROUND_URL`, `RELAY_DEBUG`, and `HOME` or `USERPROFILE` for the skill.

Changes to the starter, all in the scaffold or lane 1a:

1. `BunServices` becomes `NodeServices`. `bin.ts` stays the only file that touches `process`, along with `platform/`. Update `boundaries.grit` to say so.
2. `Output.result(value, text, exitCode = 0)` carries an exit code, and `main` returns the last one. In the starter a command that returns always exits 0.
3. `Output` follows [Output](#output) above. The starter writes JSON errors to stderr.
4. A defect exits 2. In the starter it exits 1.
5. Delete `config.ts`'s file loading, `logging.ts`, `Invocation`, the `doctor` command and their tests.

```ts
// services/output.ts
result(value: Record<string, unknown>, text: string, exitCode?: 0 | 1): Effect<void>
note(text: string): Effect<void>            // stderr, dropped with --json
// services/source.ts
read(path: string): Effect<{ name: string; markdown: string }, InputError>
replace(path: string, before: string, after: string): Effect<void, InputError>
// platform/chrome.ts
interface Shot { name: string; html: string; width: number; height: number }
findBrowser(env, platform): Promise<string | { looked: string[] }>
capture(browser: string, shots: Shot[], onShot: (name: string, png: Uint8Array) => Promise<void>, options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<void>
class CaptureError extends Error { view: string; saved: number; reason: 'exited' | 'timeout' | 'protocol' }
```

## Phases

### Phase 1: Check a file from a packed install

Demo: pack the library, install it in an empty folder outside this repository, and run `npx relay check` and `npx relay guide` there.

#### Check the ground

Ten minutes, before the scaffold. Write what you find in the Log.

1. `git log --oneline main -20` and the tracker in `README.md`: which diagram types from RFC 032 are on `main`?
2. Read `src/author/index.ts` and `Summary`. If the types added fields or renamed `parts`, the command prints them as they are. Update the examples in this plan, not the design.
3. For every type that landed, add one document of that type to the cases for `check`, `sheet`, `rename` and `link`.
4. If `docs/` has a guide for a type, add it as a `guide` topic named for the type.
5. If `src/render/legend.ts` or the page theme changed, `sheet` needs nothing: it uses `renderSheet`.

Scaffold for this phase:

- `apps/cli/package.json` and its lockfile, the root scripts and `bin`, and the tool configs.
- `build.mjs`, finished, and a `bin.ts` that loads Effect and the command tree. Lane b packs what it produces.
- **The files every later lane shares, complete for all five phases**, because phases that run side by side can't both edit them: `config.ts` with every environment variable, `errors.ts` with every tag and exit code, `cli.ts` with every command registered, and the signatures in `services/` and `platform/`. A command that isn't built yet is hidden from help and exits 2 with `This command isn't built yet.`
- Stubs for the rest of phase 1, and failing tests from these cases.

`build.mjs` runs esbuild from the root's `node_modules` with `platform: 'node'`, `format: 'esm'`, `target: 'node24'`, `minify`, `splitting`, `metafile`, the `#!/usr/bin/env node` banner, and `relay-diagrams` and `relay-diagrams/*` external. The entry is named `relay`. It clears `dist/cli/` first and copies the guides to `dist/cli/guide/`. It writes the bundled files, as paths from the repository root, to `.qa/cli-inputs.json`.

Test cases, `check`:

- A document with nested views prints the tree with sizes, then `W_FOLD` with its repair, and exits 0. `--strict` exits 1. (The parked `tests/cli.test.mjs` has a two-view shop that turns at 640 px.)
- `--json` holds the same facts, with `ok`, `file`, `column`, `diagrams`, `parts` and `findings`.
- Two errors in one file are both reported, each at its own line, and it exits 1.
- A file with no Relay diagram says so and exits 1.
- `-` reads stdin and calls it `stdin`.
- Each mistake in the error table for `Usage` and `InputError` prints one line, leaves stdout empty and exits 2. With `--json` it's on stdout as an error object, and stderr is empty.
- `--width` accepts 480 and 1088, and refuses 479, 1089, `640.5` and `wide`.
- `relay check x.md | head -1` exits quietly, run as a real process.
- SIGINT exits 130, run as a real process.

Test cases, `guide`: no topic prints the loop and then the author guide; `systems` prints the large-systems guide; an unknown topic exits 2 and lists the topics.

Test cases, `describe`: with a warning on line 5 and an error on line 20, the error comes first. Of 25 warnings, 20 are printed and the last line is `and 5 more warnings.` Errors are never cut. `Summary.findings` keeps source order and every finding.

Test cases, packaging: the archive has `dist/cli/relay.js` and the guides, `package.json` keeps `bin`, and the notices name Effect and its license. A release candidate builds from a clean export, which has no `apps/cli/node_modules`.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/tests/, apps/cli/e2e/, tests/author.test.mjs | contracts, apps/cli/src/ | | codex | merged | deliver/relay-cli-1a | the cases above are covered and each was seen failing |
| b | M | scripts/candidate/, scripts/consumer.mjs, tests/packed.mjs, .github/workflows/library.yml | contracts, scripts/candidate/library.mjs | tests/packaging.test.mjs, tests/candidate/build.test.mjs | opus | merged | deliver/relay-cli-1b | its tests pass and `npm run candidate` finishes from a clean export |
| c | S | tests/packaging.test.mjs, tests/candidate/build.test.mjs | contracts, scripts/candidate/library.mjs | | codex | merged | deliver/relay-cli-1c | the packaging cases are covered |

Scaffold: dedf8900
Tag: relay-cli-phase-1

#### Lane a brief

- Goal: `relay check` and `relay guide`, on the adapted starter.
- Interface: `checkMarkdown(markdown, width)` and `describe(name, summary)` from `relay-diagrams/author`. The services in Contracts.
- Behavior: the Spec above, for these two commands. `guide` prints `src/guide/loop.ts` first, about 15 lines: write the fences, run `check`, fix, `sheet --png`, look. Then the Markdown file, unchanged. Topics are `author` (the default, `docs/author-guide.md`) and `systems` (`docs/large-systems.md`). It ends with a line naming the other topics.
- Entry points: `bin.ts` finds the guides beside itself through `import.meta.url`; tests point `Host` at `docs/`.
- Invalid inputs: a file named `--help`, a path with spaces, a folder, a missing file, bytes that aren't UTF-8, an empty file.
- Mutations the tests must catch: exiting 0 when `valid` is false; `--strict` ignoring warnings; printing an error to stdout without `--json`; dropping the repair.
- Out of scope: `sheet`, `rename`, colors, progress output, shell completion.
- Done when: `npm --prefix apps/cli run verify` passes.

#### Lane b brief

- Goal: the packed library and the release candidate include the command and its licenses.
- Interface: `apps/cli/build.mjs`, finished in the scaffold, writes the command and `.qa/cli-inputs.json`. `collectNotices(project, inputs)` already resolves nested paths such as `apps/cli/node_modules/effect/…`.
- Behavior: `packLibrary` reads `.qa/cli-inputs.json` and passes it to `collectNotices` in place of `[]`. It never builds, because tests pack in parallel while others read `dist/`. When the project's manifest has a `bin` and that file or the list is missing, it fails and names `npm run build:cli`. The candidate's clean export runs `npm ci` in `apps/cli` too, when that folder is there, and builds the command before packing. CI installs `apps/cli` and runs its `verify`.
- Entry points: `packLibrary` is called by `scripts/candidate/steps.mjs` and the packaging tests. `tests/packed.mjs` and `scripts/consumer.mjs` pack in their own way: they need the command built, and `scripts/consumer.mjs` checks every packed path starts with `dist/`.
- Invalid inputs: a sample project in the tests with no `apps/cli`, which must still pack.
- Mutations the tests must catch: notices without Effect; an archive packed before the command was built; `bin` dropped from the packed manifest.
- Decisions already made: packing twice still gives the same bytes. `evidence/024/artifacts` is never touched.
- Out of scope: publishing, and any change to the web, site or extension artifacts.
- Done when: `npm run candidate && npm run candidate:check` pass.
- Review: `lane`, because a mistake here ships in a release.

#### Lane c brief

- Goal: `describe` puts what matters first, for every caller.
- Interface: `describe(name, summary)` keeps its signature.
- Behavior: errors in source order, then the first 20 warnings in source order, then `and N more warnings.` (`warning` for one). Everything else it prints stays the same.
- Entry points: `scripts/author.mjs` is the only other caller. `summarize` and `checkMarkdown` don't change.
- Mutations the tests must catch: sorting that breaks source order within a severity; a cut that applies to errors.
- Out of scope: the page `renderSheet` makes, and the VS Code panel.

After the lanes land, add one test inline to `tests/packaging.test.mjs`: unpack the archive, link `bin` the way npm does, and run `check` on a small file. The parked branch has it.

Also in this phase: add `apps/cli` and `build:cli` to `AGENTS.md`, `Architecture.md` and `docs/install.md`. Run the landing page's `npm ci`, because it links this package and now sees a `bin`.

### Phase 2: See it and rename it

Tag: relay-cli-phase-2
Demo: `relay sheet shop.md --out drawings --png`, then `relay rename shop.md shop.orders purchases`, on a copy of `apps/landing/src/diagrams/shop.md`.
Depends on: phase 1

`sheet` prints what `check` prints, then the page's path and each picture's. It exits the way `check` does. It creates the folder, replaces `index.html` and pictures with the same names, and deletes nothing. A document with errors still gets a page of the views that drew.

`capture` starts the browser with `--headless=new --remote-debugging-pipe --no-first-run --no-default-browser-check --disable-extensions --hide-scrollbars --user-data-dir=<new temporary folder>`. File descriptors 3 and 4 carry JSON messages ending in a zero byte. For each picture: `Emulation.setDeviceMetricsOverride` at its width and height, `Page.setDocumentContent` with its `html`, then `Page.captureScreenshot`. The 30 s limit is for each picture. Closing the browser, the process exiting, a timeout and Ctrl+C all end every pending wait, stop the process and delete the temporary folder.

`findBrowser` uses `CHROME_PATH` and nothing else when it's set. Otherwise it takes the first of Chrome, Edge and Chromium that exists: in `/Applications` and `~/Applications` on macOS; as `google-chrome`, `google-chrome-stable`, `microsoft-edge`, `chromium` or `chromium-browser` on `PATH` on Linux; under `%ProgramFiles%`, `%ProgramFiles(x86)%` and `%LocalAppData%` on Windows. It never passes `--no-sandbox`. Someone who needs it, as root in a container, can point `CHROME_PATH` at a script that does.

`rename` compiles with `compileDocument(markdown, { mode: 'marker' })`, which is what `check` uses. The default mode also picks up flowcharts without `%%@relay`, so the two commands would disagree about what's in a file. The last segment of `<path.to.part>` is the part and the rest is its view. A diagram with no view declaration has the path `diagram`. The index of the matching run is `PartName.root`. When more than one run has that view, `--line` takes the line its first fence starts on. It writes to a temporary file beside the real one with the same permissions, checks the original hasn't changed, and renames over it. Through a symlink it changes the target. With `-`, the edited Markdown goes to stdout.

Test cases, `sheet`:

- The shop's page has every view, and each PNG's size matches its `Picture`. Read the size from the PNG's header.
- `--phone`, `--theme dark` and `--width` reach the page.
- With errors in one of two diagrams, the good one is drawn and it exits 1.
- No browser: `CHROME_PATH` names a missing file. The page is there, and it exits 2.
- A browser that quits at once, and one that never answers. Use two small scripts as `CHROME_PATH` and a short limit passed to `capture`. No process or temporary folder is left.
- `--out` names a file: exits 2.

Test cases, `rename`: a part in links, commands, view paths and `%%@same` across views; a taken ID leaves the file's bytes alone and exits 1; two runs with one root ID, with and without `--line`; CRLF and a byte order mark survive; a symlink still is one; permissions stay; stdin; a part that isn't there; the same ID, which succeeds with no edits.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | apps/cli/src/platform/chrome.ts, apps/cli/src/core/sheet.ts, apps/cli/src/commands/sheet.ts, apps/cli/tests/sheet-regressions.test.ts | contracts, src/author/sheet.ts | apps/cli/tests/sheet.test.ts, apps/cli/tests/chrome.test.ts | opus | merged | | its tests pass with the installed Chrome |
| b | M | apps/cli/src/core/rename.ts, apps/cli/src/commands/rename.ts, apps/cli/src/services/source.ts, apps/cli/tests/rename-regressions.test.ts | contracts, src/author/rename.ts | apps/cli/tests/rename.test.ts | opus | merged | | its tests pass |

The scaffold registers both commands in `cli.ts`. It also gives `library.yml` a check that Chrome is installed: GitHub's Ubuntu runner comes with it, and `findBrowser` finds it on `PATH`. Don't point CI at Playwright's Chromium, which may refuse to start there without `--no-sandbox`.

Finish this phase by running the [shop brief](agent-tools-briefs.md#the-shop) once with Claude Code. Fix what confused it in the messages and the guide before going on.

### Phase 3: Playground links

Tag: relay-cli-phase-3
Demo: `relay link` prints an address, and it opens the same diagrams in Playground.
Depends on: phase 1

`<playground>#playground/v1/<data>`, where the data is Markdown, compressed with raw deflate and base64url-encoded without padding. The browser never sends the part after `#` to a server, so Relay doesn't receive or store it.

**A link holds the diagrams and leaves out the text around them.** A repository file can have private notes next to its diagram, and a link stays in chat and browser history. The command, the server and Playground all follow this rule. Comments inside a fence do travel, and the guide says so.

```ts
// relay-diagrams/link, a new entry in src/link/. No imports from markdown/, core/ or layout/
diagramsOf(document: Document): string        // '' when there are none
encodeLink(markdown: string): Promise<Result<string>>   // 'playground/v1/…', without the '#'
decodeLink(fragment: string): Promise<Result<string>>   // accepts a leading '#'
isLink(fragment: string): boolean             // starts with 'playground/', then anything but nothing
```

`diagramsOf` takes a compiled `Document`. It writes each block whose `disposition` isn't `preserve` as a fresh `mermaid` fence from `block.body`, with a fence longer than any run of backticks inside it. That drops list and quote indentation. A block follows the one before it with only a blank line when it's `adjacent` and the block just before it in the document was kept too. Otherwise a `---` line goes between them, because without it separate diagrams can join. `decodeLink` returns `E_INPUT` for damaged data or text that isn't UTF-8, `E_UNSUPPORTED` for another version, and `E_LIMIT` past 2 MiB. It stops expanding at the limit instead of measuring afterwards. It uses `CompressionStream`, so it runs in browsers, Node and Workers.

`link`, `open` and the MCP server compile with `{ mode: 'marker' }`, so they hold the diagrams `check` lists. Playground passes the document it already compiled, which includes flowcharts without `%%@relay`.

`link` and `open` refuse a document with errors. `RELAY_PLAYGROUND_URL` must be `https:`, or `http:` on `localhost` or `127.0.0.1`; anything after `#` in it is dropped. The built-in address is empty until Playground has one. A link over 8,000 characters is still printed, with a note on stderr that some chat apps cut long links. That number is a guess, kept in one constant in `src/link/`.

`open` runs `open`, `xdg-open` or, on Windows, `rundll32 url.dll,FileProtocolHandler`, with the address as one argument and no shell. If that fails it exits 2 and prints the link in the message.

What Playground does:

| When | It |
| --- | --- |
| Opens with a link | Shows the diagrams as a draft that hasn't been changed. The address keeps the link, so a reload works |
| The draft is edited | Changes the address to `#playground`, so an edited document never sits behind an old link |
| A second link arrives in the same tab, with a changed draft | Asks first. If the person says no, the draft stays and the address goes back to `#playground` |
| The link is damaged or from a newer Relay | Says "This link is damaged or incomplete. Ask for it again." or "This link needs a newer Relay.", and shows the starter example. If a changed draft is already open, the draft stays |
| The link holds too much | Says "This link holds more than Relay can open.", and does the same |
| **Copy link** is pressed | Copies a link to every diagram in the document, and says "Link copied. It holds the diagrams, not the text around them." During Edit this view it uses the edit in progress |
| There's no diagram, it has errors, or it's still drawing | Copy link is off |

`apps/web/app.mjs` needs care in two places. `show()` rewrites the address to `#playground` whenever it differs, which would erase the link. `route()` starts a draft only when there isn't one, so it ignores a second link.

Test cases, `relay-diagrams/link`: a round trip with emoji and CRLF; prose is gone; `%%` comments stay; two diagrams split by prose stay two; connected views stay connected; a fence in a list; a body holding three backticks; cut data; a wrong version; data that expands past 2 MiB stops early; an empty fragment.

Test cases, `link` and `open`: prints only the address; an error in the document; no diagrams; no Playground address; an `http:` address that isn't local; a link over the limit; `open` hands over exactly the address (through a fake opener).

Test cases, Playground: one for each row of the table above, in Chromium. The first one also in WebKit and Firefox. `scripts/bundles.mjs` proves `link` has no Markdown parser or layout engine, and Playground's `app.js` grows by less than 3 KB.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | M | src/link/, apps/cli/src/core/link.ts, apps/cli/src/commands/link.ts, apps/cli/src/commands/open.ts, apps/cli/src/platform/opener.ts, tests/link-regressions.test.mjs | contracts, src/markdown/document.ts | tests/link.test.mjs, apps/cli/tests/link.test.ts | opus | merged | | its tests pass |
| b | M | apps/web/, tests/playground-regressions.test.mjs | contracts, tests/playground.test.mjs | tests/playground-link.test.mjs | opus | merged | deliver/relay-cli-3b | its tests pass, and the older Playground tests |

The scaffold implements all four functions, since both lanes call them. Lane a covers their edge cases. The scaffold also adds the `./link` export, its line in `tests/candidate/consumer.test.mjs` its entry in `scripts/bundles.mjs`, and WebKit and Firefox to the Playwright install in `library.yml`.

Update `Apps.md` (its Playground section calls links planned) and `docs/install.md`. No analytics run on this page today. Add a line to `Apps.md` that any added later must drop the part after `#`.

**Needs a person:** paste the shop's link into Slack, Gmail, Claude and ChatGPT, and see whether it still opens. Ask Riley, set the 8,000 from the answer, and don't hold the phase for it.

### Phase 4: The skill

Tag: relay-cli-phase-4
Demo: in an empty project with only the packed package, ask Claude Code for a diagram without mentioning Relay's command.
Depends on: phase 2, phase 3

`src/guide/skill.ts` holds this text. Change it when a trial shows a reason to.

```markdown
---
name: relay
description: Draw and fix system diagrams in Markdown with Relay. Use when asked to draw, explain or document how a system, service, flow or architecture works, or to edit a mermaid fence that has %%@ lines.
---

# Draw with Relay

Relay turns a Mermaid fence in a Markdown file into a finished diagram. It can play a story step by step, and a part can open to show what's inside it.

Before writing the first diagram in a session, run `npx relay-diagrams guide`. For more than about ten parts, run `npx relay-diagrams guide systems` too.

1. Write the fences in the Markdown file.
2. Run `npx relay-diagrams check <file>`. Fix every error and warning, then run it again.
3. Run `npx relay-diagrams sheet <file> --out <temporary folder> --png` and look at the pictures of the views you changed. Fix what's hard to read.
4. Say what you drew. Offer a link, and make one with `npx relay-diagrams link <file>` only if the person says yes. Anyone with the link can read the diagrams.

- Use names that someone outside the team would know.
- To fix a warning, shorten names or move parts inside another part. Don't change the direction or drop parts that were asked for.
- To change a part's ID, use `npx relay-diagrams rename`. Don't edit it by hand.
- If pictures fail because a sandbox blocks the browser, ask to run that command outside it, or say that you haven't seen the drawing.
```

`skill install` writes `relay/SKILL.md` under `~/.claude/skills/` and `~/.agents/skills/` (Codex and others read that one). `--project` uses `.claude/skills/` and `.agents/skills/` in the current folder. An identical file is left alone. A different one is refused without `--force`, and then neither file is written. It never writes through a symlink. Copy the checks in foreman's `src/core/skill.ts`.

Test cases: both files are written, then unchanged on a second run; an edited one is refused and nothing changes; `--force`; a symlinked target; `--print` writes nothing; no home folder; `--project`. Every command and flag named in the skill, the guide's loop and `docs/install.md` exists, checked against the real command tree. The skill is under 60 lines.

One unit of work, so run it inline.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | apps/cli/src/guide/skill.ts, apps/cli/src/core/skill.ts, apps/cli/src/commands/skill.ts | contracts, foreman src/core/skill.ts | apps/cli/tests/skill.test.ts | opus | merged | | its tests pass and both trials below do |

Then two trials, as [the briefs](agent-tools-briefs.md#how-to-run-one) describe: brief 1 once with Claude Code and once with Codex. Both have to use Relay and run `check` without being told. Keep the transcripts' key points in the Log. Riley decides about the full 40 runs.

### Phase 5: MCP server for apps without a shell

Tag: relay-cli-phase-5
Demo: Claude Desktop, with `npx relay-diagrams mcp` in its settings, answers "draw how a library lends a book" with a picture.
Depends on: phase 2, phase 3

| Tool | Takes | Returns |
| --- | --- | --- |
| `read_guide` | `topic` (`author` by default) | The guide's text |
| `check_diagram` | `markdown`, `width` | What `describe` prints, and the `Summary` as structured content |
| `draw_diagram` | `markdown`, `view`, `step`, `width`, `layout` (`wide` or `phone`), `theme` | A PNG of that view, what `describe` prints, and a Playground link |
| `rename_part` | `markdown`, `part`, `new_id`, `line` | The edited Markdown |

- `view` is a path and defaults to the first view. When two have the same path, the first one is drawn. `step` is a step's ID and defaults to the still.
- A document with errors is a normal answer with findings, so the model can repair it. If the view asked for still drew, its picture comes too. If it isn't among the views that drew, the findings come back without a picture, because the error may be why.
- A tool error is for something that can't be done: a view or step that isn't in a document without errors (naming the ones that are), a refused rename, no browser, or a document over the library's limits. For `draw_diagram` without a browser, the findings and link still come back, with a sentence saying why there's no picture. That isn't a tool error.
- The link is left out when the document has errors, there's no Playground address or it's over the limit. The text then says to paste the Markdown into Playground.
- Every tool is marked read-only. Nothing is written to disk but Chrome's temporary folder.
- stdout belongs to the protocol. Logs go to stderr as one JSON line per call: tool, duration, outcome. Never the Markdown.

It uses the official SDK (`@modelcontextprotocol/server` 2.x with Zod, not `@modelcontextprotocol/sdk`). Follow the `typescript-mcp` starter for `runTool`, the tool files and the in-memory client in its tests. `runTool` there can't return an image, so it takes a function returning `{ text, structured?, image? }`. Log with a small writer, without Pino.

```ts
// apps/cli/src/mcp/server.ts. Plain promises, so the hosted server can reuse it later
interface Deps {
  version: string
  guide(topic: string): Promise<string>
  paint(shot: Shot): Promise<Uint8Array>      // Chrome here
  playgroundUrl: string | undefined
  log(record: { tool: string; ms: number; outcome: string }): void
}
createServer(deps: Deps): McpServer
// relay-diagrams/author, new
drawView(roots: PreparedRoot[], options: { view?: string; step?: string; layout?: 'wide' | 'compact'; theme?: 'light' | 'dark' }): Result<Picture>
```

`drawView` shares its drawing and page code with `renderSheet`, and passes `step` to `renderSvg`, which already takes it. An unknown view is `E_REFERENCE` and lists the paths. `commands/mcp.ts` imports the server only when it runs, so the other commands don't load it.

Test cases: `listTools` gives four tools with descriptions; each tool's success through a real client; every tool error above; a document with errors and a good first view; a phone layout; a story step; no browser; no Playground address; a real process whose stdout holds only protocol messages, and that exits when its input closes. For `drawView`: a nested view, a step, an unknown view, an unknown step, and the same size as `renderSheet` gives.

| Lane | Size | Owns files | Reads | Tests | Model | Status | Branch | Done when |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| a | S | src/author/sheet.ts, src/author/index.ts, tests/sheet-regressions.test.mjs | src/render/svg.ts | tests/sheet.test.mjs | sonnet | merged | | its tests pass |
| b | M | apps/cli/src/mcp/, apps/cli/src/commands/mcp.ts, apps/cli/tests/mcp-regressions.test.ts | contracts, the typescript-mcp starter | apps/cli/tests/mcp.test.ts, apps/cli/e2e/mcp.test.ts | opus | merged | | its tests pass |

Lane b's picture tests need `drawView`, so the scaffold writes a working first version and lane a finishes its error cases. The scaffold also adds the SDK and Zod to `apps/cli`. `drawView` needs its line in `tests/candidate/consumer.test.mjs`.

**Needs a person:** the demo in Claude Desktop, because it's a signed-in app. Automated tests cover everything else. Give Riley the settings to paste, using the packed archive's path.

## Done when

- An agent with only the packed package takes the 15-view shop from [its brief](agent-tools-briefs.md#the-shop) to a file that passes the rubric.
- A fresh Claude Code and a fresh Codex use Relay and run `check` when asked for a diagram.
- A link shows the same diagrams in Chromium, WebKit and Firefox.
- `relay mcp` works with a real MCP client, and Riley has seen it in Claude Desktop.
- `README.md`'s tracker, `AGENTS.md`, `Architecture.md`, `Product.md`, `Apps.md` and `docs/install.md` describe what exists. `park/relay-cli` is deleted.

Using any of it outside this repository waits on publishing: the package is private and the name, logo and domain are undecided ([RFC 027](../../RFCs/027-release.md)). `npx relay-diagrams` works only where the packed archive is installed. A published `relay link` has nowhere to point until Playground has an address.

## How we'll know it worked

| Outcome | Target | How we measure it |
| --- | --- | --- |
| An agent finishes without a person describing the picture | 8 of 10 briefs pass the rubric with no human turns after the request | [Ten fixed briefs](agent-tools-briefs.md), run on Claude Code and Codex |
| The tools pay for themselves | More briefs pass than with only the author guide, given the same number of agent turns | The same ten briefs, both ways |
| A new user gets a first diagram | Most finish within 5 minutes of starting the install | Five people per persona. A single early session only finds problems |

The rubric matters because "no warnings" is easy to cheat: switch the diagram to top-down, or drop the hard parts. A brief passes when there are no errors or warnings, everything it named is in the diagram, the reading direction is the one it asked for, no label was cut down until it stopped making sense, and someone who wasn't there can say what the diagram shows.

There is no usage telemetry in this plan, so we won't know adoption beyond npm downloads.

## Assumptions and risks

| Assumption | Confidence | How to check |
| --- | --- | --- |
| Agents will run `check` without being pushed | Medium | The ten briefs with the skill installed and no mention of the command. Without the skill, an agent has no way to know it exists |
| Text findings fix most problems and pictures catch the rest | Medium | Compare briefs with and without `sheet --png` |
| Chrome over a pipe works on Windows | Medium | It works on macOS, and Playwright starts Chrome the same way. Nobody has tried ours on Windows, so the docs say so until someone does |

| Risk | Impact | Response |
| --- | --- | --- |
| An agent's sandbox blocks Chrome | No pictures, only text findings | Confirmed in Codex's. The message says what happened and the page is still written |
| Chat apps cut or rewrite long links | People get broken links | Test the shop's link in Slack, Gmail, Claude and ChatGPT in phase 3, then set the warning length from what survives |

## Decisions

Riley's answers, 22 December 2026:

1. **The command ships in the npm package**, because that's easier to distribute. No compiled binaries.
2. **Links may carry a diagram's source.** The v1 rule against it is gone from [Apps.md](../../Apps.md).
3. **Nothing is published or deployed yet.** The npm release, the domain and the hosted server wait. Everything in this plan is built and tried from a packed archive.

Defaults chosen here, which Riley can change: npm and Node instead of the starter's Bun, to match the rest of this repository; the MCP server lives inside `apps/cli/`, so there's one lockfile and one bundle; and the hosted server is its own plan.

## Log

Phase tags, review findings and what happened to each go here.

### The first phase

- 23 December, checking the ground. All six types are on `main`: flowchart, sequence, state, ER, class and Gantt. `Summary` gained `type`, `messages` and `notes` on a view, and nothing was renamed, so the command prints it unchanged. The guides are still `author-guide.md` and `large-systems.md`, which cover every type, so there are no extra topics. The landing page's shop now has 19 views: the brief still asks for 15.
- Riley asked for the agents to be Codex Astra and Claude Opus, with tests and code written by different ones. The scaffold holds the finished `check`, `guide` and `describe`, so lanes a and c became their tests.
- effect and `@effect/platform-node` are 4.2.2. The command is 580 KB. `guide` takes 0.06 s, because the library loads only when a command draws.
- `OpenFailed` was added for a browser that won't open. The plan had the behavior without a name.

### The other phases

- 23 December. Phases 2 to 5 were written on one branch and land together, because one person wrote them and their tests ran beside them. `partsNamed` joined the author entry, so the command and the MCP server find a part the same way.
- `apps/cli/package-lock.json` is an input of a release candidate, since the root's lockfile doesn't cover it.
- The test lanes found that a reply from Chrome that isn't JSON crashed the command and left its folder behind. Fixed.
- The first review read phases 1 to 5 and had 25 findings. Fixed: links and hard links in an output folder are replaced instead of written through; a password or query in `RELAY_PLAYGROUND_URL` never reaches a link; the MCP server draws one picture at a time and stops when a call is cancelled or the app leaves; stdin stops at 2 MiB; a result that can't be written exits 2; a byte order mark no longer hides a fence on line 1; a path from `check --json` works in `rename` and `draw_diagram`; and smaller ones.
- Not fixed, on purpose. `parent/../file` through a linked folder follows the path as written, and `rename` can be fooled by swapping a link for one to an identical file while it runs. Neither happens by accident. `skill install` names the file it couldn't write but keeps the one it did, and running it again finishes. Ending Chrome's child processes on Windows needs someone with Windows.
- Trials, one run each from the packed package with the skill installed: [results](agent-tools-briefs.md#results). The shop trial showed a queue breaking "stream" after the a in a tight drawing. Fixed in the layout.
- The final review, over the whole diff, had eight blocks and two follow-ups. All ten are fixed: a link kept only part of a block whose fence was longer than three backticks; a rename, a sheet or a skill cut off halfway could leave a broken file, so each is now written beside the old one and swapped in; a byte order mark moved the drawing in the reader and on a site; a document with no diagram made a link; a `null` from Chrome and an ill-formed name crashed the command; many MCP calls at once printed a warning; CI tested links only in Chromium; and leaving an edit didn't stop a link that was still opening. A check of those fixes found two leftovers, also fixed: a very large fence that was never closed could still bring the text after it into a link, and an ill-formed name was repeated in the MCP server's answer. Not fixed: 22 diagrams that each hold 32,000 backticks in a row make a link that is too large, and the command says so.

## Follow-ups

- Try the command on Windows: finding Chrome, taking pictures and ending it.
