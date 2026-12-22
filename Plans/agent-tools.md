# Agent tools: a command, Playground links, a skill and an MCP server

**Status:** draft for Riley, 22 December 2026. Not started. Builds on [RFC 031](../RFCs/031-authoring.md), which supplies the functions these tools call.

## TL;DR

People who want a Relay diagram mostly ask an agent for one, and their agent doesn't have this repository. We give the agent a `relay` command to write, check, see and fix a diagram, and give the person a link that opens the result in Playground. A skill tells agents with a shell when to use the command. A hosted MCP server gives the same tools to agents that have no shell. The command comes first because the other three either call it or copy what it does.

## Problem

### Who

| Person | Their agent | What they have today |
| --- | --- | --- |
| A developer documenting a system in a repository | Claude Code, Codex or Cursor, with a shell | A Markdown file their agent wrote blind |
| Someone explaining a system in a chat, a doc or a deck | A chat app with no shell or files | Nothing. They paste source into Playground by hand |

### What

An agent struggles to draw a good diagram because it can't see what Relay drew, so the person becomes its eyes: open the preview, describe what's wrong, ask again. Someone without an editor extension can't open the result at all.

### Evidence

One case is well documented and it's our own. An agent wrote the landing page's 15-view shop. All 15 views compiled on the first try, and then it took four throwaway scripts to learn that seven had folded into narrow columns ([RFC 031](../RFCs/031-authoring.md#the-problem)). We have no evidence from outside users, because nothing is published. The author sessions in [RFC 026](../RFCs/026-pilot.md) are the first chance to get some, so run one session per persona with an agent doing the typing.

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
  %%@subtitle mcp "Hosted, stores nothing"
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
  %%@step linked "It fixes the file and hands over a link"
  %%@send shell -> cli "open"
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
  chat[Chat agent] --> gate[Request limits]
  gate --> server[Tool list]
  server --> tools[Author tools]
  server --> painter[Picture maker]
  server --> link[Playground link]

  %%@relay 1
  %%@view agents.mcp
  %%@summary "Each request gets a fresh server. Nothing is written down after the reply."
  %%@kind gate gateway
  %%@subtitle gate "Size and rate"
  %%@subtitle server "New for each request"
  %%@subtitle painter "SVG to PNG"
```

### With a shell

1. The person says "draw how checkout works in docs/checkout.md".
2. The agent runs `npx relay-diagrams guide`, writes the fences, then runs `check`.
3. `check` lists every view with its size and says what to shorten. The agent fixes it and checks again.
4. `sheet --png` saves a picture per view. The agent looks at the ones it changed.
5. `open` prints a Playground link. The agent puts it in its reply.

### Without a shell

1. The person adds the Relay connector to their chat app. There is no account to make.
2. They ask for a diagram. The agent calls `read_guide`, then `draw_diagram` with Markdown.
3. The reply carries the picture, the findings and a Playground link.
4. The person opens the link, explores, edits, and copies the Markdown to wherever it will live.

The two things to protect are that it's **obvious** (a new user needs one command or one URL) and **transparent** (every reply says what was drawn and what's wrong with it). Those pull against each other when a file has 30 findings, so text output shows errors first and counts the rest. `--json` always has everything.

## What others do

| Product | Approach | Learn from it | Where Relay differs |
| --- | --- | --- | --- |
| [Mermaid's MCP server](https://mermaid.ai/docs/ai/mcp-server) | Hosted at `mcp.mermaid.ai`. One tool validates and renders, and returns a PNG and a playground link. Every call needs a Mermaid account | One call for check plus picture | No account. Findings about layout as well as syntax |
| [Excalidraw's MCP server](https://github.com/excalidraw/excalidraw-mcp) | Hosted. Draws an editable canvas inside the chat with [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) | The person interacts without leaving the chat | The result is text you can commit |
| [Mermaid Live Editor](https://github.com/mermaid-js/mermaid-live-editor) | The link holds the diagram, compressed, after the `#` | People already expect links like this | Whole documents with nested views |
| [foreman](https://foreman.steamfield.io/docs) | A CLI that teaches agents through `guide`, `--help` and an installable skill | The structure of our command | See distribution, below |

## 1. The command

| Command | What it does |
| --- | --- |
| `relay check <file>` | Prints every view with its size, then what to fix. `--width`, `--strict` |
| `relay sheet <file> --out <folder>` | Writes one page with every view. `--png` adds a picture per view |
| `relay rename <file> <path.to.part> <new-id>` | Renames a part everywhere it appears. `--line` picks between runs with the same root ID |
| `relay open <file>` | Opens the file in Playground. `--print` only prints the link |
| `relay guide [topic]` | Prints the author guide, or `systems` for large ones |
| `relay skill install` | Installs the skill. `--print` writes it to stdout |

A file argument of `-` reads stdin. `--json` works everywhere and prints one JSON value. Exit codes are 0 for done, 1 for problems in the document (warnings too with `--strict`), 2 when the command couldn't run, and 130 when interrupted.

| Problem | What the user sees | What they can do |
| --- | --- | --- |
| The file has errors | Each with `file:line`, a code and a repair | Fix and rerun |
| No browser for `--png` | The page is written, then exit 2 naming `CHROME_PATH` | Set it, or open the page |
| A browser hangs | Stopped after 30 s, naming the view and the pictures already saved | Rerun |
| A new ID is taken | Which view has it. The file is untouched | Pick another |
| The link would be too long | The length, and that some chat apps cut long links | Share the file |

**How it's built.** Copy foreman's structure and start from `stacks new typescript-cli`, which is the same design: Effect 4 with `effect/cli`, a `bin.ts` that supplies the platform, thin commands over programs in `core/`, results through one `Output` service, and tagged errors in one exit-code table. It lives in `apps/cli/` with its own lockfile, like the landing page. Commands call `relay-diagrams/author` and contain no diagram logic. Tests follow the stack: Vitest drives the real parser on real files, and a short suite runs the built command.

Two things differ from foreman, on purpose:

- **It ships as one bundled JavaScript file inside the `relay-diagrams` package, not as a compiled Bun binary.** foreman needs a binary for its daemon and terminal UI. Relay's users already have Node, because they run `npx`. One package means the command and the library can't be different versions, and Effect is bundled, so a site that installs the library doesn't get it as a dependency. The cost is that someone without Node can't use it. If they turn up, foreman's release scripts already build the binaries.
- **There is no config file, log file or daemon.** The stack ships the first two. Delete them, because every run is one file in and one answer out.

A hand-written version of `check` is parked on the local branch `park/relay-cli`. Its tests and wording are the starting point. Delete the branch when phase 1 lands.

## 2. Playground links

`/playground/#playground/v1/<document>`, where the document is the Markdown, deflated and base64url-encoded. The browser never sends the part after `#` to a server, so Relay doesn't receive or store it. The 15-view shop is 9,022 bytes and becomes a 3,784-character link.

- Playground gets a **Copy link** button. It's the only thing in the app that makes a link.
- Opening one shows the document as an unsaved draft. The link stays in the address bar until the first edit, so a reload works and an edited document never sits behind an old link.
- A damaged link, one from a newer version, or one that expands past the existing 2 MiB document limit says so and leaves the starter example in place. Expansion stops at the limit instead of checking afterwards.
- `linkTo(markdown)` lives in `relay-diagrams/author`, so the command, the server and Playground can't disagree about the format.

This changes a v1 rule. [Apps.md](../Apps.md) says "No silent sharing, source-bearing URLs". The privacy reason behind it still holds: anyone with the link can read the diagram, and chat apps keep it. So links are only made when asked for, the button says what the link contains, and any analytics on the page must drop the fragment.

## 3. The skill

One `SKILL.md`, generated from the same text as `relay guide` so they can't drift. It says when to reach for Relay, the write-check-look-fix loop, and to run `guide` for the rest. It stays under 60 lines because every session that loads it pays for it.

Two ways to install: `npx relay-diagrams skill install` for Claude Code, and `npx skills add <repo>` for the other agents the [skills installer](https://github.com/vercel-labs/skills) supports.

## 4. The MCP server

| Tool | Takes | Returns |
| --- | --- | --- |
| `read_guide` | A topic | The guide's text |
| `check_diagram` | Markdown, column width | The summary and findings |
| `draw_diagram` | Markdown, view path, wide or phone, light or dark | A PNG of that view, the findings and a Playground link |
| `rename_part` | Markdown, part, new ID | The edited Markdown |

A document with errors is a normal answer with findings, so the model can repair it. Tool errors are for input that can't be processed at all. Every tool is read-only and marked that way, since the server holds nothing to change.

**How it's built.** Start from `stacks new typescript-mcp`: the official v2 SDK (`@modelcontextprotocol/server`), Zod schemas, one file per tool, errors written for the model, and tests that connect a real client. It goes in `apps/mcp/`. The stack serves stdio and leaves HTTP as a later decision. We make that decision now: use the SDK's `createMcpHandler`, which builds a fresh server for each request and speaks both current protocol versions. We skip stdio, because an agent that can start a local process can run the command.

**Where it runs.** Cloudflare Workers on a paid plan is the first choice, because the platform stops a request that uses too much CPU, which a layout loop can't do to itself. Checking the 15-view shop takes 0.5 to 0.9 s of CPU on an Apple laptop. The free plan allows 10 ms per request, so it won't work. If the picture maker doesn't fit in a Worker, the same handler runs in a small Node container.

**Limits.** The handler checks no origin, host or token by itself, so those checks go in front of it. No sign-in, 256 KiB of Markdown per request, a rate limit per address, and a CPU limit per request. Logs record the tool, duration and outcome, never the Markdown.

**The unknown is the picture.** Drawings are laid out for system fonts, and a server has none. Phase 4 starts with a one-day test: turn five example views into PNGs with `resvg` and a bundled font, and compare them with Chrome's. If text overflows its boxes, the choices are to measure with the bundled font on the server or to rent a headless browser.

## Phases

Each one is useful by itself.

| Phase | A person can | Done when |
| --- | --- | --- |
| 1. Command | Have their agent check, picture and rename diagrams in any repository | An agent with only the packed package takes the 15-view shop from a one-paragraph brief to no warnings |
| 2. Links | Open and share a diagram with one click | A link from `relay open` shows the same document in Chrome, Safari and Firefox |
| 3. Skill | Stop telling their agent about the command | Asked to "add an architecture diagram to the README", a fresh Claude Code and a fresh Codex both use Relay and run `check` |
| 4. MCP server | Do all of it from a chat app | The no-shell walkthrough above works in Claude with nothing installed |
| 5. In the chat | Open a part and play a story inside the conversation | The drawing is interactive in a host that supports MCP Apps, and a picture everywhere else |

Phases 1 to 3 can be built now and tried from a packed archive. Real use of any of them waits on publishing: the package is private and the name, logo and domain are undecided ([RFC 027](../RFCs/027-release.md)). Phase 4 can't have a public URL until there's a domain.

## Scope

**Must have:** phases 1 to 4 as described.

**Should have:** phase 5. MCP Apps is an official extension, and its overview lists Claude and VS Code among the hosts. Support varies, so the picture has to be good enough without it.

**Won't have, and why:**

- Accounts, saved diagrams or short links. Each one means storing people's documents.
- An `edit` command or tool. Agents edit Markdown well already.
- Generating a diagram from code. The agent does that part.
- A stdio MCP server, standalone binaries or self-update. See above.
- Uploading to Notion, Confluence or GitHub.

## How we'll know it worked

| Outcome | Target | How we measure it |
| --- | --- | --- |
| An agent finishes without a person describing the picture | 8 of 10 briefs, no human turns between the request and a file with no warnings | Ten fixed briefs, run on Claude Code and Codex, kept as a repeatable check |
| A new user gets a first diagram | Under 5 minutes from install to an open Playground link | One pilot session per persona |
| The tools pay for themselves | Fewer agent turns than the same brief with only the author guide | The same ten briefs, both ways |

There is no usage telemetry in this plan, so we won't know adoption beyond npm downloads and server request counts.

## Assumptions and risks

| Assumption | Confidence | How to check |
| --- | --- | --- |
| Agents will run `check` without being pushed | Medium | The ten briefs, before writing the skill |
| Text findings fix most problems and pictures catch the rest | Medium | Compare briefs with and without `sheet --png` |
| Effect 4 works with this repository's TypeScript 5.9 | Low | First hour of phase 1. If not, `apps/cli` pins its own compiler |

| Risk | Impact | Response |
| --- | --- | --- |
| Server pictures don't match the browser's | Phase 4 slips | The one-day test comes first |
| Chat apps cut or rewrite long links | People get broken links | Test the shop's link in Slack, Gmail, Claude and ChatGPT in phase 2, then set the warning length from what survives |
| The public server is used as free compute | Cost | Rate, size and CPU limits, and a switch that turns off `draw_diagram` alone |

## Decisions for Riley

1. **One package with a bundled command, or compiled binaries like foreman?** I recommend one package.
2. **Is it fine to drop the "no source-bearing URLs" rule in Apps.md** for links a person asks for? Phase 2 depends on it.
3. **Who hosts the server, and under which domain?** Needed before phase 4 is public, not before it's built.
