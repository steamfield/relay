/** Serves MCP on this process's stdin and stdout. */

import type { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";

/** Serves until the app closes its end or the signal aborts. stdout carries only the protocol. */
export async function serveOnStdio(
  createServer: () => McpServer,
  onError: (error: Error) => void,
  signal: AbortSignal,
): Promise<void> {
  const handle = serveStdio(createServer, { onerror: onError });
  await new Promise<void>((resolve) => {
    process.stdin.once("end", resolve);
    process.stdin.once("close", resolve);
    signal.addEventListener("abort", () => resolve(), { once: true });
  });
  await handle.close();
}
