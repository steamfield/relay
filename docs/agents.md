# Use Relay with a coding agent

Teach your agent to draw with Relay, look at what it drew and fix it before it says it's finished.

An agent can't see a drawing it writes as text. Relay tells it the size of each diagram and what's wrong, and saves pictures it can look at.

An agent that misspells a part's name, for example, gets the line it's on and the names it can use, so it can fix the line and check again.

<!-- demo: agent -->

## Install the skill

Claude Code, Codex and other agents that run commands need only the skill. With Node 24 or newer, run this in your project.

```sh
npx -y @steamfield/relay skill install --project
```

```text
Installed /Users/you/shop/.claude/skills/relay/SKILL.md
Installed /Users/you/shop/.agents/skills/relay/SKILL.md
```

The paths above are examples. Add `--print` to read the skill without writing files. Commit both files and your teammates' agents have it too. Without `--project`, the skill goes in your home folder and works in every project. If you've edited the skill, a later install stops and leaves your version alone unless you add `--force`.

The command and MCP tools read ordinary Mermaid. Add `%%@relay 1` only for steps, view names and other `%%@` lines. Ask the agent to [check the files](command.md), fix warnings as well as errors in diagrams it changes, and check again.

Ask for a drawing in your own words, such as "draw how a refund works in docs/refunds.md". The agent reads the author guide, writes the diagram, checks it and looks at the pictures. For the pictures it needs Chrome or Edge on your computer.

## Change what the agent drew

You don't have to ask for every small change. Run `npx -y @steamfield/relay preview docs/refunds.md` and choose **Edit parts** to rename a part, put a diagram inside it or move a few parts into a diagram of their own. Save, and the agent finds your changes in the file. For a link the agent gave you, **Edit parts** is in Playground too.

Keep asking the agent for anything larger, such as a new flow or a different way to split the system.

## Connect an app over MCP

An app that can't run commands, such as Claude Desktop, can use the same tools from an MCP server on your computer. Add this to the app's MCP settings to run `npx -y @steamfield/relay mcp`.

```json
{
  "mcpServers": {
    "relay": {
      "command": "npx",
      "args": ["-y", "@steamfield/relay", "mcp"]
    }
  }
}
```

If the app can't find `npx`, [install Relay](getting-started.md#install-it) in a project and use this instead. Replace `/path/to/your/project` with its full path.

```json
{
  "mcpServers": {
    "relay": {
      "command": "node",
      "args": ["/path/to/your/project/node_modules/@steamfield/relay/dist/cli/relay.js", "mcp"]
    }
  }
}
```

If the app can't find `node`, put its full path in `command`. `which node` prints it. The app then has six tools:

| Tool | What it does |
| --- | --- |
| `read_guide` | Returns the guide to writing a diagram |
| `check_diagram` | Lists every diagram with its size, and what to fix |
| `draw_diagram` | Returns a picture, the same list, and a Playground link |
| `extract_parts` | Moves parts of a crowded flowchart into a diagram of their own, and lists the links that now cross into it |
| `add_diagram_inside` | Puts a small diagram inside a part, for the agent to finish |
| `rename_part` | Changes a part's ID everywhere the document uses it |

The last three return the edited document. The server gets the Markdown from the app and never reads or writes your files. The Playground link holds the diagrams in the address, so making one uploads nothing. Anyone you give it to can read them.
