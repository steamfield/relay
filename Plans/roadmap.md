# Roadmap: from here to ready to market

> **Status:** Approved by the owner, 25 December 2026, and brought up to date on 26 December. Ordinary Mermaid, `relay preview` and the extension are [built](done/daily-use-build.md) as version 0.2.0. Everything else waits for `npm login`, the store accounts or a real phone. This page owns the dates, the finish line and what done means. The [plans index](README.md#open-work-in-order) owns the order. The linked plans own the details.

Relay is ready to market when a stranger can install it, use it on the Markdown they already have, watch a coding agent draw, and edit in VS Code or Cursor. Seven items came before that, and five are left. Everything after the line waits for people to arrive.

```mermaid
gantt
  title What is left before we market Relay
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view roadmap

  section Built
  Ordinary Mermaid          :done, plain, 2026-12-25, 1d
  Live local preview        :done, preview, 2026-12-25, 1d
  VS Code extension         :done, extension, 2026-12-25, 1d

  section Publish
  Publish to npm            :crit, npm, 2026-12-28, 1d
  Extension in the stores   :crit, editor, after npm, 2d

  section Prove
  Phones and other browsers :checks, 2026-12-28, 3d
  Use it for a week         :crit, use, after editor, 7d
  Fix and release           :crit, fix, after use checks, 2d
  Ready to market           :milestone, ready, after fix, 0d

  section After launch
  Pull request comments     :pulls, after ready, 1d
  Docs site plugins         :sites, after pulls, 2d
  Accounts and saving       :accounts, after sites, 3d
```

The dates assume npm is set up on 28 December and that decisions come the same day. The week of use is a real week, and store reviews can add days. If npm slips, everything slips with it.

## Before the line, in order

| Item | Done when | Details |
| --- | --- | --- |
| Publish to npm | A fresh agent in a repository without a `package.json` draws a checked diagram from the public package | [Daily use, 1](daily-use.md#1-publish-to-npm) |
| Work on ordinary Mermaid, in many files (built) | 95% of the diagrams Mermaid draws in the owner's repositories are accepted, and one command checks a whole folder | [Daily use, 2](daily-use.md#2-work-on-ordinary-mermaid-in-many-files) |
| `relay preview` (built) | An agent's edit appears without a reload, and **Save** writes to the file | [Daily use, 3](daily-use.md#3-relay-preview-the-web-app-on-a-local-file) |
| The extension in the stores | Someone installs it from the store in VS Code and in Cursor, and writes a story with completion | [Daily use, 4](daily-use.md#4-the-editor-extension-in-the-stores), and [the steps](daily-use.md#put-it-in-the-stores) |
| Check phones and other browsers | The [launch check](#launch-check) passes | [025](../RFCs/025-assurance.md#checks-carried-over) |
| Use it for a week | Every new diagram in two of the owner's other repositories is drawn with Relay, and each problem is written down | [Daily use, order](daily-use.md#order) |
| Fix what the checks and the week found, and release | Nothing found in the checks or the week still blocks a reader or an author, and that version is on npm, the site and both stores |  |

The owner said on 25 December 2026 that seeing the drawing in the IDE matters more than help with the syntax, because agents write the source. In the extension, whatever keeps a drawing on screen comes first.

If time runs short, don't cut npm or the week of use.

### Launch check

- [ ] The landing page, a docs page and a Playground link work on a real iPhone and a real Android phone.
- [ ] Playground draws, copies and downloads in Safari and Firefox. `tests/browsers.test.mjs` checks this in Firefox and in WebKit, the engine of Safari. It still needs a look in Safari itself.
- [ ] A screen reader can read a diagram's steps and play them.
- [ ] A Playground link still opens after being sent through Slack, Gmail, Claude and ChatGPT.
- [ ] The local MCP server works in Claude Desktop.
- [ ] The two [Cloudflare settings](public-release.md#not-done-yet) are changed.
- [ ] Every install command in the README and the docs was run against the public package.
- [ ] The docs describe the released version, and say what hasn't been tested, such as Windows.

## The line: ready to market

All seven items are done and the launch check passes. Then we announce it. An idea that comes up before then goes below the line, unless the week of use shows that people can't work without it.

## After the line, in order

| Item | Why it can wait | Starts when | Details |
| --- | --- | --- | --- |
| Pull request comments | The Playground link can be pasted by hand until then | The line is passed | [Daily use, 5](daily-use.md#5-pull-requests) |
| Docs site plugins: a tested Docusaurus setup, then VitePress | Sites that use remark work today | The line is passed. Users' requests set the order | [029](../RFCs/029-vitepress.md) |
| Accounts and saving | Playground works without an account, and in a repository the file is the save. Accounts also bring terms and strangers' data to look after. Launch visitors tell us whether people want them | The line is passed, and the owner has settled where it runs | [Saved diagrams, phases 0 and 1](saved-diagrams.md#phases) |
| Share, publish and embed | It needs accounts, a separate domain and somebody to answer reports | People save a second diagram | [Saved diagrams, phase 2](saved-diagrams.md#phases) |
| Hosted MCP server | Coding agents have a shell, and desktop apps have the local server | People ask for it in chat apps | [Hosted MCP server](agent-tools-hosted.md) |
| Public pages and a gallery, Obsidian | They need an audience first | Later | [Saved diagrams, phases 3 and 4](saved-diagrams.md#phases), [028](../RFCs/028-obsidian.md) |

The last three aren't on the chart, because what happens after launch decides whether they start.

## Decisions for the owner

Settled on 25 December 2026, when the owner approved this plan:

- The npm package is `@steamfield/relay`. The tested 0.1.0 goes up first, then 0.2.0 from `main`.
- The command reads unmarked Mermaid fences by default.
- Accounts come after the line. Sign-in uses Better Auth, [as decided before](saved-diagrams.md#decisions-for-the-owner).

Still open:

1. **The stores.** The extension's publisher name is `steamfield` unless it's taken. The owner has to create the accounts before the extension can be listed.
2. **Where accounts run.** Recommended: the Cloudflare Worker with D1 and R2. Needed before accounts and saving.
