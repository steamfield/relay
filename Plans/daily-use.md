# Plan: Relay in daily development

> **Status:** Version 0.2.0 is on `main`, not published. Items 2, 3 and 4 and the part of 1 that needs no login are built, in the [delivery plan](done/daily-use-build.md), 25 December 2026. Publishing and the stores wait for the owner. The [plans index](README.md#open-work-in-order) owns the order, and the [roadmap](roadmap.md) the finish line and the open decisions.

What's left before Relay can replace Mermaid in a repository where people and coding agents write docs every day. Each item is small enough to become its own `ce:deliver` plan.

The flow we're aiming for: an agent writes a diagram in a Markdown file, the developer watches it change in a browser or an editor, fixes a word by hand, and commits. The reviewer sees Relay's drawing from the pull request. Git keeps the history.

## Where things stood before 0.2.0

This is the state on 25 December 2026, before items 2 to 4 were built. Most of the tools existed. What's missing is getting them, using them on ordinary Mermaid, and seeing the result where the work happens.

| Need | Today | Gap |
| --- | --- | --- |
| Install it | The workflow built and tested 0.1.0. npm refused it because there's no login | `npm install` and `npx` fail for everybody |
| Use it on existing docs | Playground, the reader and VS Code draw ordinary Mermaid | The command and the skill see only fences with `%%@relay 1` |
| Agent writes and checks | Skill, `check`, `sheet --png`, and a local MCP server with four tools | They need the package. `check` takes one file at a time |
| Watch an agent work | `relay open` puts a copy in Playground | The copy doesn't follow the file, and edits there don't reach it |
| Write in an editor | A VS Code extension with preview, all views, F2 rename, quick fixes and SVG export | It has to be built from source, can't install in Cursor, and has no completion or highlighting |
| Review a pull request | GitHub draws plain Mermaid | Nobody sees Relay's drawing or the steps |
| Save | The Markdown file | See [Saving](#saving) |

### Tried on real files

On 25 December 2026 we ran `validateDocument` with `plain: true` over the Mermaid in the owner's other local repositories: 154 different diagrams in 92 files. None of them has a Relay marker.

- Relay accepts 134 of them (87%). 44 of the 134 have at least one warning. This checks that they compile, not that the drawings look good.
- `relay check` on one of those files says "No Relay diagrams found" and exits 1.
- Of the 20 it refuses, 7 have text over 80 characters, 5 have a tag, link, list or line break in a label that Relay can't draw, and 1 has more than 100 links. The other 7 are five syntax errors and two Gantt tasks that end before they start. Nobody has checked yet whether Mermaid draws those seven.

## The work

### 1. Publish to npm

Everything else depends on this. The steps are in [public-release.md](public-release.md#not-done-yet).

1. The owner logs in to npm and publishes the tested 0.1.0 archive. Then rerun the failed job, which makes the GitHub release.
2. Set up npm's trusted publisher, and straight away release what's on `main` as 0.2.0. `main` is 62 commits past the `v0.1.0` tag, including Relay's own charts. npm drops a trusted publisher that isn't used within two days, so do both together.
3. Make `npx` work with no local install, because many repositories aren't JavaScript. Change `docs/agents.md`, `docs/command.md` and the MCP settings to `npx -y @steamfield/relay …`, and try them in a Python repository.

**Done when** a fresh Claude Code and a fresh Codex, in a repository without a `package.json`, install the skill and draw a checked diagram from the public package.

### 2. Work on ordinary Mermaid, in many files

- `relay check docs/ README.md` takes files, folders and globs, and prints one summary. One file keeps today's output and `--json` shape.
- The command and the MCP tools read unmarked fences of the eleven types, as Playground does. An unmarked fence Relay can't draw is reported, but fails the check only with `--strict`. A marked one still fails. A Markdown build stays marker-only by default, because a site may have its own Mermaid.
- Close the two largest gaps from the trial: long label text, and tags, links and line breaks in labels. Wrap or shorten where a reader loses nothing, and warn when something is left out.
- Keep the 154 diagrams' results as a baseline. The files are private, so only the counts go in this repository, and each fixed case gets a small made-up fixture.

**Done when** Relay accepts at least 95% of the diagrams in that set that Mermaid 13 accepts, and one command checks all the docs of one of those repositories.

### 3. `relay preview`: the web app on a local file

This is the missing link between the web app and an agent. `relay preview docs/refunds.md` serves Playground from the package on `127.0.0.1` and opens it.

- The drawing follows the file when an agent or an editor saves it, and keeps the open view and the selected step.
- Edits in the browser can be saved to the file with **Save**. If the file changed since it was read, the page shows both versions and overwrites neither.
- A folder lists its files that have diagrams.
- **Copy reference** on a part gives `docs/refunds.md:14 shop.orders`, to paste into a chat with an agent.
- It listens only on this computer, checks `Host` and `Origin`, needs a token from the address it printed, and writes only to the files it was started with.

It needs Playground's bundle in the package. `.qa/web` is 5.8 MB unpacked, examples included, and the package is 3.6 MB, so measure what can be shared or left out first.

The skill then tells an agent to offer `relay preview` when the person wants to look.

**Done when** an agent edits a file and the open page changes without a reload, and a word changed in the page is in the file after **Save**.

### 4. The editor extension, in the stores

- Publish to the VS Code Marketplace and to Open VSX, which other editors use. It needs a real publisher name in place of `relay-local`.
- Lower the minimum version. The extension asks for VS Code 1.150, and the owner's Cursor is built on 1.128, so it can't be installed there. Find the oldest version whose APIs we use, and test in Cursor.
- Show errors in Problems when a Markdown file with diagrams opens. Today they appear only while the preview is open.
- Complete `%%@` commands, part IDs, states and view paths. The compiler already knows them, and its errors list the valid names.
- Highlight Mermaid and `%%@` lines inside fences. Explain a command on hover.
- Add snippets for a flowchart with steps, a sequence and a diagram inside a part.

**Done when** someone installs it from the store in VS Code and in Cursor, and writes a story with completion alone, without opening the language reference.

#### Put it in the stores

Everything else in this item is built. Version 0.2.0 has been in the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=steamfield.relay-diagrams) since 1 January 2027. It isn't in Open VSX yet.

The owner:

- [x] Create the publisher `steamfield` at [marketplace.visualstudio.com/manage](https://marketplace.visualstudio.com/manage), with a Microsoft account. The ID can't be changed later. If it's taken, choose another before the first upload, because it's also `publisher` in `apps/vscode/package.json`.
- [ ] For Open VSX, which Cursor and other editors use, sign in at [open-vsx.org](https://open-vsx.org) with GitHub, connect an eclipse.org account and accept the Publisher Agreement. Then make an access token.
  **Blocked until 4 January 2027.** Eclipse is down for the holidays, so the account can't be made yet. Until this is done, Cursor users can't install Relay from their store. Upload the same version as the Marketplace has. The steps are under Publish, below.

Before the first upload:

- [x] Add `icon` to the manifest, a PNG of at least 128 by 128 pixels. The stores refuse an SVG. The owner approves the picture.
- [x] Add `license`, `repository`, `homepage`, `bugs` and `keywords` to the manifest, and put `LICENSE` and a changelog in the VSIX. `apps/vscode/build.mjs` writes the VSIX itself, so check that its `extension.vsixmanifest` carries them too.
- [x] Rewrite `apps/vscode/README.md` as the store page. Pictures need `https` addresses and can't be SVG.

Publish:

- [x] Upload the VSIX that the release candidate tested, by hand, on the publisher's page.
- [ ] For Open VSX, run `npx ovsx create-namespace steamfield`, then `npx ovsx publish <file>`.
- [ ] Install it from the store in VS Code and in Cursor, and open a file with diagrams. VS Code installs it from the Marketplace. Cursor waits for Open VSX.
- [ ] When it's in Open VSX, change **In Cursor** in `docs/vscode.md` and the line about Cursor in `README.md`.
- [x] Change the places that say it isn't in a store: `README.md`, `docs/vscode.md` and the tracker.
- [ ] Later, publish from `release.yml` with the Marketplace's trusted publishing. Don't build on a global access token: Azure DevOps retires those on 27 January 2027.

The rules are from the [Marketplace](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) and [Open VSX](https://github.com/eclipse-openvsx/openvsx/wiki/Publishing-Extensions) guides, read on 26 December 2026.

### 5. Pull requests

A GitHub Action, in this repository, that runs `relay check` on the Markdown files a pull request changes and keeps one comment up to date.

- The comment lists each changed diagram with its findings and an **Open in Playground** link. The diagram is in the link, so nothing is uploaded.
- When a link is too long for a comment, it says how to run `relay preview`.
- A pull request from a fork gets a read-only token, so the same text goes in the job summary.
- Pictures in the comment wait. GitHub needs an address to show an image, and that means storing people's diagrams somewhere.

**Done when** a pull request in one of the owner's private repositories shows the comment, and pushing again updates it.

## Order

The [plans index](README.md#open-work-in-order) ranks these. 1 to 4 come before Relay is marketed, and 5 after.

1 comes first. 2 and 4 don't depend on each other and can run side by side. 3 follows 2, because it opens the same ordinary files. 5 follows 2, because it checks many files.

After 1 to 4, stop and use it: install the skill in two of the owner's other repositories, and write every diagram there with Relay for a week.

## Saving

For this flow, the file in the repository is the saved diagram. Git gives it history, review and sharing with the team, and item 3 lets the web app write to it. Accounts would add a second copy that drifts from the docs.

[Saved diagrams](saved-diagrams.md) comes after launch. It's for diagrams that belong to no repository, and for readers outside it who need one address that stays current.

## Not now

- A [hosted MCP server](agent-tools-hosted.md). Coding agents have a shell, and the local server covers desktop apps. It's for chat apps with nothing installed.
- VitePress, Obsidian and a tested Docusaurus setup. They matter for publishing docs, and less for writing them. Choose by what the first users ask for.
- A canvas editor, and drawing a system from its code. An agent does the second one already.
- The formal quality review and pilot, [025](../RFCs/025-assurance.md) and [026](../RFCs/026-pilot.md). The owner decided they don't block a release. The week of use gives earlier answers.
