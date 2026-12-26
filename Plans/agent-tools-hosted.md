# Hosted MCP server and diagrams in the chat

**Status:** later, after launch. It's rank 12 on the [roadmap](roadmap.md#after-the-line-in-order). Split out of [the agent tools plan](done/agent-tools.md) on 22 December 2026.

**Don't start this until all three are true.** The first two are, as of 26 December 2026: the local server is on `main`, and Playground is at relay.steamfield.io.

1. The local MCP server in [phase 5](done/agent-tools.md#phase-5-mcp-server-for-apps-without-a-shell) is on `main`. This reuses its tools.
2. Riley has picked a name and a domain, and Playground has a public address ([RFC 027](../RFCs/027-release.md)).
3. Riley has picked where it runs, after the test below, and agreed to the cost.

## What it adds

Someone with a chat app and nothing installed adds a connector by URL, asks for a diagram, and gets a picture, the findings and a Playground link. There is no account. `createServer` from `apps/cli/src/mcp/server.ts` is served over HTTP from a new app, `apps/mcp/`, with a different picture maker.

## Do this first: a one-day test

It answers two questions, and the rest can't be estimated without them.

1. **Can the server draw the same picture as a browser?** Turn five views into PNGs with `resvg`: the shop's outer view, `shop.orders`, a story step, a phone layout and a dark one. Try fonts we may bundle, in regular and semibold. Pass: every label stays inside the width `src/layout/advances.json` gives it, and nothing overlaps next to the Chrome picture. If no font passes, price a rented headless browser.
2. **Does the 15-view shop fit the host?** Run `draw_diagram` on it in a Worker with 128 MB and in a small Node container. Record peak memory, CPU time and the monthly price of each.

Write the results in this file, recommend one, and ask Riley. Then turn the rest into a `ce:deliver` plan.

## What's settled

**Hosted.** The local server speaks over stdio, so this part is new: the SDK's `createMcpHandler`, which builds a fresh server for each request, and a logger that suits the host. The tools and their helper come from the local server.

**Where it runs.** Decide after the test above, because both options have a problem. Cloudflare Workers stops a request that uses too much CPU, which a layout loop can't do to itself, but the layout engine, the picture maker and fonts have to fit in 128 MB of memory. A small Node container has the room, and then we have to run each request in a worker thread with its own deadline. Checking the 15-view shop takes 0.5 to 0.9 s of CPU on an Apple laptop. Workers' free plan allows 10 ms, so it would need the paid one.

**Limits.** The server is open to anyone, and `check_diagram` costs nearly as much as `draw_diagram`. So:

- 64 KiB of Markdown and 25 views per request. The library's own limits are far higher.
- `draw_diagram` lays out the view it was asked for, and checks the rest without drawing them.
- 5 s of CPU per request, then a tool error that says to split the document.
- A daily budget for the whole server, and a switch that turns off both tools and leaves the guide.
- A rate limit per address, set high, because a chat product sends all its users through a few addresses. The daily budget is what protects the bill.
- Requests with no `Origin` are allowed, since chat products call from their servers. A browser `Origin` has to be on a list. `Host` has to be ours.
- Logs record the tool, duration and outcome, never the Markdown.

**Pictures.** Relay measures text from a table of widths (`src/layout/advances.json`), so a drawing has the same layout on every machine. The table is wide enough for the system fonts people have. A server has none of them. That's why the test looks for a font we can bundle. Measuring with a different font on the server is ruled out, because the same diagram would then come out different in the chat and in Playground.

## Done when

- The [walkthrough without a shell](done/agent-tools.md#without-a-shell) works in Claude with nothing installed.
- A request over each limit gets the answer described above, and the logs hold no Markdown.
- The switch turns drawing off without a deploy.

## Later: open a part inside the chat

Once the server is in use, the drawing can be interactive in hosts that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), with the picture everywhere else. It needs its own plan. Support varies between hosts, so check the ones people use by then.
