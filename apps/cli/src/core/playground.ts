/** Where Playground is, and the links that open a document there. Plain functions, so the MCP server uses them too. */

import type { Result } from "@steamfield/relay";
import type { Destination } from "@steamfield/relay/link";
import type { Skipped, skippedIn } from "@steamfield/relay/markdown";
import type { PreparedView } from "@steamfield/relay/publish";

/** The public Playground. */
const builtIn = "https://relay.steamfield.io/playground/";

/** A usable address or a repair for the configured address. */
export type Playground = { url: string } | { message: string; repair: string };

const isLocal = ({ protocol, hostname }: URL) =>
  protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname);

/** Reads the address the person set, or the public one when they set none, or says why Relay can't link to it. */
export function playgroundAt(address = builtIn): Playground {
  const url = URL.parse(address);
  const allowed = url && (url.protocol === "https:" || isLocal(url));
  // The address isn't repeated, because a password in it would end up in a log or a chat.
  if (!allowed || url.username || url.password)
    return {
      message: "RELAY_PLAYGROUND_URL isn’t an address Relay can link to.",
      repair:
        "Use one that starts with https://, or http://localhost while testing, without a user name or password.",
    };
  // A link is shared, and the query could hold a token.
  url.search = "";
  url.hash = "";
  return { url: url.href };
}

/** A shareable address and the fences left out of it. */
export interface Link {
  omitted: Skipped[];
  url: string;
  length: number;
  /** Some chat apps would cut it. */
  long: boolean;
}

/**
 * Returns a link to the diagrams of a document that has no errors, without the text around them.
 *
 * @param findings - What checking the same Markdown in `warn` mode found. An ordinary fence that failed there,
 * even as late as its layout, is left out.
 */
export async function linkTo(
  playground: string,
  markdown: string,
  findings: Parameters<typeof skippedIn>[1],
  destination?: { view: PreparedView; step?: string },
): Promise<Result<Link>> {
  const [{ compileDocument, skippedIn }, { diagramsOf, encodeLink, fenceInLink, LONG_LINK }] =
    await Promise.all([import("@steamfield/relay/markdown"), import("@steamfield/relay/link")]);
  // check selects diagrams the same way, so a link holds the ones it lists.
  const document = compileDocument(markdown, { mode: "warn" });
  if (!document.ok) return document;
  const omitted = skippedIn(document.value, findings);
  const blocks = document.value.blocks.map((block, index) =>
    block.lenient && omitted.some((item) => item.block === index + 1)
      ? { ...block, disposition: "fallback" as const }
      : block,
  );
  const kept = { ...document.value, blocks };
  let start: Destination | undefined;
  if (destination) {
    const { view, step } = destination;
    const index = blocks.findIndex((block) => block.range.start === view.fence.start);
    const fence = fenceInLink(kept, index);
    if (fence === undefined)
      return {
        ok: false,
        diagnostics: [
          {
            code: "E_REFERENCE",
            severity: "error",
            range: view.range,
            message: "This view was left out of the link.",
            repair: "Choose a view Relay can draw.",
          },
        ],
      };
    start = { fence, view: view.scene.path, step };
  }
  const fragment = await encodeLink(diagramsOf(kept), start);
  if (!fragment.ok) return fragment;
  const url = `${playground}#${fragment.value}`;
  return { ok: true, value: { omitted, url, length: url.length, long: url.length > LONG_LINK } };
}
