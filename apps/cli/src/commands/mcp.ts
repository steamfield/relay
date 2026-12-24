import { Command } from "effect/cli";
import { mcp } from "../core/mcp";

export const mcpCommand = Command.make("mcp", {}, mcp).pipe(
  Command.withDescription("Serve these tools over MCP to an app on this computer."),
);
