/** Where Playground is, and the links that open a document there. Plain functions, so the MCP server uses them too. */

import type { Result } from "relay-diagrams";

/** Empty until Playground has a public address. */
const builtIn = "";

export type Playground = { url: string } | { message: string; repair: string };

const isLocal = ({ protocol, hostname }: URL) =>
  protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname);

/** Reads the address the person set, or says why Relay can't link to it. */
export function playgroundAt(address = builtIn): Playground {
  if (!address)
    return {
      message: "This build has no Playground address.",
      repair: "Set RELAY_PLAYGROUND_URL.",
    };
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

export interface Link {
  url: string;
  length: number;
  /** Some chat apps would cut it. */
  long: boolean;
}

/** Returns a link to the diagrams of a document that has no errors, without the text around them. */
export async function linkTo(playground: string, markdown: string): Promise<Result<Link>> {
  const [{ compileDocument }, { diagramsOf, encodeLink, LONG_LINK }] = await Promise.all([
    import("relay-diagrams/markdown"),
    import("relay-diagrams/link"),
  ]);
  // check selects diagrams the same way, so a link holds the ones it lists.
  const document = compileDocument(markdown, { mode: "marker" });
  if (!document.ok) return document;
  const fragment = await encodeLink(diagramsOf(document.value));
  if (!fragment.ok) return fragment;
  const url = `${playground}#${fragment.value}`;
  return { ok: true, value: { url, length: url.length, long: url.length > LONG_LINK } };
}
