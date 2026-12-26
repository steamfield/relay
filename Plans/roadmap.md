# Roadmap: from here to ready to market

> **Status:** Approved by the owner, 25 December 2026. Ranks 2 and 3 and the build part of 4 are [built](daily-use-build.md) as version 0.2.0. Everything else waits for `npm login`, the store accounts or a real phone. This page owns the order and the finish line. The linked plans own the details.

Relay is ready to market when a stranger can install it, use it on the Markdown they already have, watch a coding agent draw, and edit in VS Code or Cursor. Seven items are left before that. Everything after the line waits for people to arrive.

```mermaid
gantt
  title What is left before we market Relay
  dateFormat YYYY-MM-DD
  %%@relay 1
  %%@view roadmap

  section Build
  Publish to npm            :crit, npm, 2026-12-28, 1d
  Ordinary Mermaid          :crit, plain, after npm, 1d
  Live local preview        :crit, preview, after plain, 2d
  VS Code and Cursor        :editor, after npm, 2d

  section Prove
  Use it for a week         :crit, use, after preview editor, 7d
  Phones and other browsers :checks, after preview editor, 3d
  Fix and release           :crit, fix, after use checks, 2d
  Ready to market           :milestone, ready, after fix, 0d

  section After launch
  Accounts and saving       :accounts, after ready, 3d
  Pull request comments     :pulls, after ready, 1d
  Docs site plugins         :sites, after pulls, 2d
```

The dates assume npm is set up on 28 December and that decisions come the same day. The build lengths are estimates from this repository's history, where a delivery of several phases took between an hour and a day. The week of use is a real week, and store reviews can add days. If npm slips, everything slips with it.

## Before the line, in order

| Rank | Item | Why it's here | Done when | Details |
| --- | --- | --- | --- | --- |
| 1 | Publish to npm | The site tells people to run an install that fails | A fresh agent in a repository without a `package.json` draws a checked diagram from the public package | [Daily use, 1](daily-use.md#1-publish-to-npm) |
| 2 | Work on ordinary Mermaid, in many files | It's what every new user already has, and `relay check` finds none of it | 95% of the diagrams Mermaid draws in the owner's repositories are accepted, and one command checks a whole folder | [Daily use, 2](daily-use.md#2-work-on-ordinary-mermaid-in-many-files) |
| 3 | `relay preview` | Nobody can watch a local file change today, or save to it from the web app | An agent's edit appears without a reload, and **Save** writes to the file | [Daily use, 3](daily-use.md#3-relay-preview-the-web-app-on-a-local-file) |
| 4 | The extension in the stores | It has to be built from source, and can't be installed in the owner's Cursor | Someone installs it from the store in VS Code and in Cursor, and writes a story with completion | [Daily use, 4](daily-use.md#4-the-editor-extension-in-the-stores), and [the steps](daily-use.md#put-it-in-the-stores) |
| 5 | Use it for a week | It shows what we got wrong before strangers do | Every new diagram in two of the owner's other repositories is drawn with Relay, and each problem is written down | [Daily use, order](daily-use.md#order) |
| 6 | Check phones and other browsers | People will open a post on their phones, and Relay hasn't been tried on a real one | The [launch check](#launch-check) passes | [025](../RFCs/025-assurance.md#checks-carried-over) |
| 7 | Fix what 5 and 6 found, and release | The announcement should point at the version we tested | Nothing found in 5 or 6 still blocks a reader or an author, and that version is on npm, the site and both stores | |

The owner said on 25 December 2026 that seeing the drawing in the IDE matters more than help with the syntax, because agents write the source. In 4, whatever keeps a drawing on screen comes first.

If time runs short, cut completion and hover from 4. Don't cut 1, 2, 3 or 5.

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

| Rank | Item | Why it can wait | Starts when | Details |
| --- | --- | --- | --- | --- |
| 8 | Accounts and saving | Playground works without an account, and in a repository the file is the save. Accounts also bring terms and strangers' data to look after. Launch visitors tell us whether people want them | The line is passed, and the owner has settled where it runs | [Saved diagrams, phases 0 and 1](saved-diagrams.md#phases) |
| 9 | Pull request comments | The Playground link can be pasted by hand until then | The line is passed | [Daily use, 5](daily-use.md#5-pull-requests) |
| 10 | Docs site plugins: a tested Docusaurus setup, then VitePress | Sites that use remark work today | The line is passed. Users' requests set the order | [029](../RFCs/029-vitepress.md) |
| 11 | Share, publish and embed | It needs accounts, a separate domain and somebody to answer reports | People save a second diagram | [Saved diagrams, phase 2](saved-diagrams.md#phases) |
| 12 | Hosted MCP server | Coding agents have a shell, and desktop apps have the local server | People ask for it in chat apps | [Hosted MCP server](agent-tools-hosted.md) |
| 13 | Public pages and a gallery, Obsidian | They need an audience first | Later | [Saved diagrams, phases 3 and 4](saved-diagrams.md#phases), [028](../RFCs/028-obsidian.md) |

Items 11 to 13 aren't on the chart, because what happens after launch decides whether they start.

## Decisions for the owner

Settled on 25 December 2026, when the owner approved this plan:

- The npm package is `@steamfield/relay`. The tested 0.1.0 goes up first, then 0.2.0 from `main`.
- The command reads unmarked Mermaid fences by default.
- Accounts come after the line. Sign-in uses Better Auth, [as decided before](saved-diagrams.md#decisions-for-the-owner).

Still open:

1. **The stores.** The extension's publisher name is `steamfield` unless it's taken. The owner has to create the accounts before rank 4 can finish.
2. **Where accounts run.** Recommended: the Cloudflare Worker with D1 and R2. Needed before rank 8.
