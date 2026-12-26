/** Where Playground is, and the links that open a document there. Plain functions, so the MCP server uses them too. */

import type { Result } from "@steamfield/relay";

/** The public Playground. */
const builtIn = "https://relay.steamfield.io/playground/";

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

/** A shareable address and the number of skipped ordinary diagrams. */
export interface Link {
  omitted: number;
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
  findings: readonly { code: string; block?: number }[],
): Promise<Result<Link>> {
  const [{ compileDocument }, { diagramsOf, encodeLink, LONG_LINK }] = await Promise.all([
    import("@steamfield/relay/markdown"),
    import("@steamfield/relay/link"),
  ]);
  // check selects diagrams the same way, so a link holds the ones it lists.
  const document = compileDocument(markdown, { mode: "warn" });
  if (!document.ok) return document;
  const failed = new Set(
    findings.filter(({ code }) => code.startsWith("E_")).map(({ block }) => block),
  );
  const blocks = document.value.blocks.map((block, index) =>
    block.lenient && failed.has(index + 1) ? { ...block, disposition: "fallback" as const } : block,
  );
  const omitted = blocks.filter(
    ({ lenient, disposition }) => lenient && disposition === "fallback",
  ).length;
  const fragment = await encodeLink(diagramsOf({ ...document.value, blocks }));
  if (!fragment.ok) return fragment;
  const url = `${playground}#${fragment.value}`;
  return { ok: true, value: { omitted, url, length: url.length, long: url.length > LONG_LINK } };
}
