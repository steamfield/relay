/** What the command knows about where it runs. bin.ts supplies the real one, and tests their own. */

import { Context, Layer } from "effect";

export class Host extends Context.Service<
  Host,
  {
    glob: typeof import("node:fs/promises").glob;
    version: string;
    platform: string;
    /** The folder that relative paths start from. */
    cwd: string;
    /** The folder that holds the guides. */
    guides: string;
    /** The folder holding the local preview page. */
    previewPage: string;
    /** Milliseconds between preview stream heartbeats. */
    heartbeatMs?: number;
    /** Marks Ctrl-C as a normal end to the preview. */
    previewReady: () => void;
    readStdin: () => Promise<Uint8Array>;
    openUrl: (url: string) => Promise<void>;
    /** Writes one line of server output to stderr. */
    logLine: (text: string) => void;
  }
>()("relay/Host") {
  static layer = (value: Host["Service"]) => Layer.succeed(Host, value);
}
