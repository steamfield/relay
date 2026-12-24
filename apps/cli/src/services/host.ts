/** What the command knows about where it runs. bin.ts supplies the real one, and tests their own. */

import { Context, Layer } from "effect";

export class Host extends Context.Service<
  Host,
  {
    version: string;
    platform: string;
    /** The folder that relative paths start from. */
    cwd: string;
    /** The folder that holds the guides. */
    guides: string;
    readStdin: () => Promise<Uint8Array>;
    openUrl: (url: string) => Promise<void>;
  }
>()("relay/Host") {
  static layer = (value: Host["Service"]) => Layer.succeed(Host, value);
}
