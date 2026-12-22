# Agent tools: a command, Playground links, a skill and an MCP server

**Status:** draft for Riley, 22 December 2026, reviewed once against the code. Not started. Builds on [RFC 031](../RFCs/031-authoring.md), which supplies the functions these tools call.

## TL;DR

People who want a Relay diagram mostly ask an agent for one, and their agent doesn't have this repository. We give the agent a `relay` command to write, check, see and fix a diagram, and give the person a link that opens the result in Playground. A skill tells agents with a shell when to use the command. A hosted MCP server gives the same tools to agents that have no shell, and the same server runs locally for people who can't send their diagrams out. The command comes first because the other three either call it or copy what it does.

## Problem

### Who

| Person | Their agent | What they have today |
| --- | --- | --- |
| A developer documenting a system in a repository | Claude Code, Codex or Cursor, with a shell | A Markdown file their agent wrote blind |
| Someone explaining a system in a chat, a doc or a deck | A chat app with no shell or files | Nothing. They paste source into Playground by hand |

### What

An agent struggles to draw a good diagram because it can't see what Relay drew, so the person becomes its eyes: open the preview, describe what's wrong, ask again. Someone without an editor extension can't open the result at all.

### Evidence

One case is well documented and it's our own. An agent wrote the landing page's 15-view shop. All 15 views compiled on the first try, and then it took four throwaway scripts to learn that seven had folded into narrow columns ([RFC 031](../RFCs/031-authoring.md#the-problem)). We have no evidence from outside users, because nothing is published. The first evidence comes from our own trials in each phase. Keep them apart from the pilot in [RFC 026](../RFCs/026-pilot.md): its authors do timed tasks unaided on a frozen build, and an agent doing the typing would spoil the result.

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
  %%@subtitle mcp "Hosted or local"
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
5. The agent says what it drew and offers a link. If the person wants one, `link` prints it.

### Without a shell

1. The person adds the Relay connector to their chat app. There is no account to make.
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
| [foreman](https://foreman.steamfield.io/docs) | A CLI that teaches agents through `guide`, `--help` and an installable skill | The structure of our command | See distribution, below |

## 1. The command

| Phase | Command | What it does |
| --- | --- | --- |
| 1 | `relay check <file>` | Prints every view with its size, then what to fix. `--width`, `--strict` |
| 1 | `relay sheet <file> --out <folder>` | Writes one page with every view. `--png` adds a picture per view. `--width`, `--phone`, `--theme` |
| 1 | `relay rename <file> <path.to.part> <new-id>` | Renames a part everywhere it appears. `--line` picks between runs with the same root ID |
| 1 | `relay guide [topic]` | Prints the author guide, or `systems` for large ones |
| 2 | `relay link <file>` | Prints a Playground link and nothing else |
| 2 | `relay open <file>` | Opens that link in the browser. An agent should use `link` |
| 3 | `relay skill install` | Installs the skill. `--print` writes it to stdout |
| 4 | `relay mcp` | Serves the MCP tools to a local app |

A file argument of `-` reads stdin. Exit codes are 0 for done, 1 for problems in the document (warnings too with `--strict`), 2 when the command couldn't run, and 130 when interrupted.

| Problem | What the user sees | What they can do |
| --- | --- | --- |
| The file has errors | Each with `file:line`, a code and a repair | Fix and rerun |
| No browser for `--png` | The page is written, then exit 2 naming the places it looked and `CHROME_PATH` | Set it, or open the page |
| A browser hangs | Stopped after 30 s, naming the view and the pictures already saved | Rerun |
| A new ID is taken | Which view has it. The file is untouched | Pick another |
| Two runs share the root ID | Exit 2 with the line each one starts on | Rerun with `--line` |
| The link would be too long | The length, and that some chat apps cut long links | Share the file |

### What each command has to pin down

`check` is `checkMarkdown` followed by `describe`. Today `describe` prints findings in source order with no cap, so errors-first ordering and the cap of 20 warnings go into `describe` itself, where the server gets them too.

`sheet --png` can't use Playwright, which is a development dependency and too large to bundle. It starts the installed Chrome or Edge without a window and talks to it over the DevTools protocol through a pipe, so no port is opened. It looks at `CHROME_PATH`, then the usual install locations on macOS, Windows and Linux. Each `Sheet.pictures` entry is captured at exactly its own width and height.

`rename` finds a part by view path and ID. A diagram with no view declaration has the path `diagram`, so its parts are `diagram.<id>`. With `-`, the edited Markdown goes to stdout, since there is no file to change.

`--json` prints one object with `ok` and either `error` or these fields:

| Command | Fields |
| --- | --- |
| `check` | The `Summary` from `relay-diagrams/author`, unchanged |
| `sheet` | `page`, and `pictures` with view path, file, width and height |
| `rename` | `edits` with line, column, old and new text. `markdown` too when reading stdin |
| `guide` | `topic`, `text` |
| `link`, `open` | `url`, `length` |
| `skill install` | `files` written |

### How it's built

Copy foreman's structure and start from `stacks new typescript-cli`, which is the same design: Effect 4 with `effect/cli`, a `bin.ts` that supplies the platform, thin commands over programs in `core/`, results through one `Output` service, and tagged errors in one exit-code table. It lives in `apps/cli/` with its own lockfile and compiler, like the landing page. Commands call `relay-diagrams/author` and contain no diagram logic. Tests follow the stack: Vitest drives the real parser on real files, and a short suite runs the built command.

It ships as one bundled JavaScript file inside the `relay-diagrams` package, where foreman ships a compiled Bun binary. foreman needs a binary for its daemon and terminal UI. Relay's users already have Node, because they run `npx`. One package means the command and the library can't be different versions, and Effect is bundled, so a site that installs the library doesn't get it as a dependency. The cost is that someone without Node can't use it. foreman's npm packages wouldn't fix that, since their launcher needs Node too. It would take binaries on GitHub Releases or Homebrew.

Five parts of the stack have to change for that:

1. The platform is Bun. Use `@effect/platform-node`, build a Node ESM file with a `#!/usr/bin/env node` line, and update the boundary lint rules and end-to-end tests to match.
2. `main.ts` exits 0 whenever a command returns, and prints nothing to stdout when it fails. `check` has to print its findings to stdout and exit 1, so a result carries its own exit code.
3. A defect exits 1. Here 1 means the document has problems, so defects and bad flags exit 2.
4. The stack ships a config file and a log file. Delete both, because every run is one file in and one answer out.
5. The packed library lists no bundled code in its notices (`collectNotices(project, [])` in `scripts/candidate/library.mjs`). Pass it the command's bundle so Effect's license is included, and add the `bin` entry to the packaging tests.

A hand-written version of `check` is parked on the local branch `park/relay-cli`. Its tests and wording are the starting point. Delete the branch when phase 1 lands.

## 2. Playground links

`<playground>#playground/v1/<document>`, where the document is Markdown, compressed with raw deflate and base64url-encoded. The browser never sends the part after `#` to a server, so Relay doesn't receive or store it. The 15-view shop is 9,022 bytes and becomes a 3,784-character link.

**A link holds the diagrams and leaves out the text around them.** A repository file can have private notes next to its diagram, and a link stays in chat and browser history. The command, the server and Playground all follow this rule. Anyone who wants to share the prose shares the file.

- Playground gets a **Copy link** button that says what the link contains. During Edit this view it copies every diagram in the document with the current edit applied, which is what the person sees after Apply.
- Opening a link shows the diagrams as an unsaved draft. The link stays in the address bar until the first edit, so a reload works and an edited document never sits behind an old link.
- Opening a second link in the same tab asks before replacing a changed draft.
- A damaged link, one from a newer version, or one that expands past the existing 2 MiB document limit says so and leaves the starter example in place. Expansion stops at the limit instead of checking afterwards.

`apps/web/app.mjs` needs work for this. `show()` rewrites the address to `#playground`, which would erase the link, and `route()` ignores a changed address once a draft exists.

Encoding and decoding live in a new entry, `relay-diagrams/link`, built on `CompressionStream` so it runs in browsers, Node and Workers. It can't go in `relay-diagrams/author`: that entry loads the layout engine, which Playground keeps out of its main script (98 KB today, against 1.5 MB for the worker). The bundle check has to assert that `link` stays free of it.

Playground has no public address yet, and it's served from different paths in development and on the landing page. The base URL is a build constant that `RELAY_PLAYGROUND_URL` overrides, so phase 2 can be built and tested against a local server.

This changes a v1 rule. [Apps.md](../Apps.md) says "No silent sharing, source-bearing URLs". The privacy reason behind it still holds: anyone with the link can read the diagram, and chat apps keep it. In a repository, a link is made only when the person asks. In a chat, `draw_diagram` always includes one, because the diagram is already in that conversation. Analytics on the page must drop the fragment.

## 3. The skill

One short `SKILL.md`, under 60 lines because every session that loads it pays for it. It says when to reach for Relay, gives the write-check-look-fix loop, says to offer a link instead of making one, and sends the agent to `relay guide` for the syntax. It's its own text, the way foreman does it. The guide alone is longer than 60 lines. A test checks that every command and flag the skill names exists.

`npx relay-diagrams skill install` writes it for Claude Code (`~/.claude/skills/`) and for agents that read `.agents/skills/`, Codex included. `--project` puts it in the current repository. Once the repository is public, `npx skills add <repo>` works too, through the [skills installer](https://github.com/vercel-labs/skills).

## 4. The MCP server

| Tool | Takes | Returns |
| --- | --- | --- |
| `read_guide` | `topic` | The guide's text |
| `check_diagram` | `markdown`, `width` | The summary and findings |
| `draw_diagram` | `markdown`, `view`, `step`, `width`, `layout` (wide or phone), `theme` | A PNG of that view, the findings and a Playground link |
| `rename_part` | `markdown`, `part`, `new_id`, `line` | The edited Markdown |

`view` defaults to the first one. When the link would be too long, `draw_diagram` leaves it out and says to paste the Markdown into Playground, since a chat user has no file to share. A document with errors is a normal answer with findings, so the model can repair it. Tool errors are for input that can't be processed at all. Every tool is read-only and marked that way, since the server holds nothing to change.

**How it's built.** Start from `stacks new typescript-mcp`: the official v2 SDK (`@modelcontextprotocol/server`), Zod schemas, one file per tool, errors written for the model, and tests that connect a real client. It goes in `apps/mcp/`. One `createServer` is served two ways.

**Locally, as `relay mcp`.** The stack does this already. It covers apps that run local servers but give the agent no shell, such as Claude Desktop, and people who aren't allowed to send an architecture diagram to someone else's server. It draws with the installed browser, like `sheet --png`, and needs no domain, so it ships first.

**Hosted.** The stack says it isn't for this, so it's new work: the SDK's `createMcpHandler`, which builds a fresh server for each request; a logger that isn't Pino on stderr; and a tool helper that can return an image, which the stack's can't.

**Where it runs.** Decide after a one-day test, because both options have a real problem. Cloudflare Workers stops a request that uses too much CPU, which a layout loop can't do to itself, but the layout engine, the picture maker and fonts have to fit in 128 MB of memory. A small Node container has the room, and then we have to run each request in a worker thread with its own deadline. Checking the 15-view shop takes 0.5 to 0.9 s of CPU on an Apple laptop. Workers' free plan allows 10 ms, so it would need the paid one.

**Limits.** The server is open to anyone, and `check_diagram` costs nearly as much as `draw_diagram`. So:

- 64 KiB of Markdown and 25 views per request. The library's own limits are far higher.
- `draw_diagram` lays out the view it was asked for, and checks the rest without drawing them.
- 5 s of CPU per request, then a tool error that says to split the document.
- A daily budget for the whole server, and a switch that turns off both tools and leaves the guide.
- A rate limit per address, set high, because a chat product sends all its users through a few addresses. The daily budget is what protects the bill.
- Requests with no `Origin` are allowed, since chat products call from their servers. A browser `Origin` has to be on a list. `Host` has to be ours.
- Logs record the tool, duration and outcome, never the Markdown.

**The unknown is the picture.** Relay measures text from a table of widths (`src/layout/advances.json`), so a drawing has the same layout on every machine. The table is wide enough for the system fonts people have. A server has none of them. The one-day test turns five example views into PNGs with `resvg` and looks for a font we can bundle, in regular and semibold, that stays inside those widths. If none does, rent a headless browser. Measuring with a different font on the server is ruled out, because the same diagram would then come out different in the chat and in Playground.

## Phases

Each one is useful by itself.

| Phase | A person can | Done when |
| --- | --- | --- |
| 1. Command | Have their agent check, picture and rename diagrams in any repository | An agent with only the packed package takes the 15-view shop from a one-paragraph brief to a file that passes the rubric below |
| 2. Links | Open and share a diagram with one click | A link from `relay link` shows the same diagrams in Chrome, Safari and Firefox |
| 3. Skill | Stop telling their agent about the command | Asked to "add an architecture diagram to the README", a fresh Claude Code and a fresh Codex both use Relay and run `check` |
| 4a. Local MCP | Use the tools from an app with no shell | `relay mcp` works in Claude Desktop |
| 4b. Hosted MCP | Use them with nothing installed | The no-shell walkthrough above works in Claude |
| 5. In the chat | Open a part and play a story inside the conversation | The drawing is interactive in a host that supports MCP Apps, and a picture everywhere else |

All of these except 4b can be built now and tried from a packed archive. Real use of any of them waits on publishing: the package is private and the name, logo and domain are undecided ([RFC 027](../RFCs/027-release.md)). Links need the domain too. A published `relay link` has nowhere to point until Playground has an address.

## Scope

**Must have:** phases 1 to 4 as described.

**Should have:** phase 5. MCP Apps is an official extension, and its overview lists Claude and VS Code among the hosts. Support varies, so the picture has to be good enough without it.

**Won't have, and why:**

- Accounts, saved diagrams or short links. Each one means storing people's documents.
- An `edit` command or tool. Agents edit Markdown well already.
- Generating a diagram from code. The agent does that part.
- Standalone binaries or self-update. See above.
- Uploading to Notion, Confluence or GitHub.

## How we'll know it worked

| Outcome | Target | How we measure it |
| --- | --- | --- |
| An agent finishes without a person describing the picture | 8 of 10 briefs pass the rubric with no human turns after the request | Ten fixed briefs, run on Claude Code and Codex, kept as a repeatable check |
| The tools pay for themselves | More briefs pass than with only the author guide, given the same number of agent turns | The same ten briefs, both ways |
| A new user gets a first diagram | Most finish within 5 minutes of starting the install | Five people per persona. A single early session only finds problems |

The rubric matters because "no warnings" is easy to cheat: switch the diagram to top-down, or drop the hard parts. A brief passes when there are no errors or warnings, everything it named is in the diagram, the reading direction is the one it asked for, no label was cut down until it stopped making sense, and someone who wasn't there can say what the diagram shows.

There is no usage telemetry in this plan, so we won't know adoption beyond npm downloads and server request counts.

## Assumptions and risks

| Assumption | Confidence | How to check |
| --- | --- | --- |
| Agents will run `check` without being pushed | Medium | The ten briefs with the skill installed and no mention of the command. Without the skill, an agent has no way to know it exists |
| Text findings fix most problems and pictures catch the rest | Medium | Compare briefs with and without `sheet --png` |
| Chrome over a pipe works on Windows | Low | Try it before writing the rest of `--png`. The fallback is a local port |

| Risk | Impact | Response |
| --- | --- | --- |
| Server pictures don't match the browser's | Phase 4b slips. 4a doesn't | The one-day test comes first |
| Chat apps cut or rewrite long links | People get broken links | Test the shop's link in Slack, Gmail, Claude and ChatGPT in phase 2, then set the warning length from what survives |
| The public server is used as free compute | Cost | The limits above |

## Decisions for Riley

1. **One package with a bundled command, or compiled binaries like foreman?** I recommend one package.
2. **Is it fine to drop the "no source-bearing URLs" rule in Apps.md?** Links would hold the diagrams only, be made on request in a repository, and always come with a drawing in a chat. Phase 2 depends on it.
3. **Which domain, and who hosts the server?** The domain is needed before phase 2 is published, the host before 4b is public. Neither blocks building.
