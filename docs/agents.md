# Use Relay with a coding agent

Teach your agent to draw with Relay, look at what it drew and fix it before it says it's finished.

An agent can't see a drawing it writes as text. Relay tells it the size of each diagram and what's wrong, and saves pictures it can look at.

An agent that misspells a part's name, for example, gets the line it's on and the names it can use, so it can fix the line and check again.

<!-- demo: agent -->

## Install the skill

Claude Code, Codex and other agents that run commands need only the skill. In a project where you [installed Relay](getting-started.md#install-it), run:

```sh
npx @steamfield/relay skill install --project
```

```text
Installed /Users/you/shop/.claude/skills/relay/SKILL.md
Installed /Users/you/shop/.agents/skills/relay/SKILL.md
```

Commit both files and your teammates' agents have it too. Without `--project`, the skill goes in your home folder and works in every project. If you've edited the skill, a later install stops and leaves your version alone unless you add `--force`.

Then ask for a drawing in your own words, such as "draw how a refund works in docs/refunds.md". The agent reads the author guide, writes the diagram, checks it and looks at the pictures. For the pictures it needs Chrome or Edge on your computer.

## Connect an app over MCP

An app that can't run commands, such as Claude Desktop, can use the same tools from an MCP server on your computer. Install Relay in a folder, then add this to the app's MCP settings with the full path to that folder:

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

If the app can't find `node`, put its full path in `command`. `which node` prints it. The app then has four tools:

| Tool | What it does |
| --- | --- |
| `read_guide` | Returns the guide to writing a diagram |
| `check_diagram` | Lists every diagram with its size, and what to fix |
| `draw_diagram` | Returns a picture, the same list, and a Playground link |
| `rename_part` | Changes a part's ID everywhere the document uses it |

The server gets the Markdown from the app and never reads or writes your files. The Playground link holds the diagrams in the address, so making one uploads nothing. Anyone you give it to can read them.
