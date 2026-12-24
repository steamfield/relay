/** Serves MCP on this process's stdin and stdout. */

import type { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport, serveStdio } from "@modelcontextprotocol/server/stdio";

/** Serves until the app closes either end or the signal aborts. stdout carries only the protocol. */
export async function serveOnStdio(
  createServer: () => McpServer,
  onError: (error: Error) => void,
  signal: AbortSignal,
): Promise<void> {
  // The transport waits on stdout once for each reply, and Node would print a warning about eleven.
  process.stdout.setMaxListeners(0);
  const transport = new StdioServerTransport();
  const handle = serveStdio(createServer, { transport, onerror: onError });
  const closed = new Promise<void>((resolve) => {
    // serveStdio has set its own by now. A failed write to stdout ends up here too.
    const { onclose } = transport;
    transport.onclose = () => {
      onclose?.();
      resolve();
    };
  });
  const close = () => void handle.close();
  signal.addEventListener("abort", close, { once: true });
  if (signal.aborted) close();
  await closed;
}
