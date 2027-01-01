/** Makes the address that opens a file in Playground. The address carries the file itself. */
import { encodeLink } from "@steamfield/relay/link";
import { site } from "../site.ts";

/**
 * Puts a file in a link to Playground on this site. It works in the build and in the browser.
 *
 * @param markdown The whole file, with its fences.
 * @returns The address from the site's root, or `undefined` when Relay can't put the file in a link.
 */
export async function playgroundLink(markdown: string): Promise<string | undefined> {
  const link = await encodeLink(markdown);
  return link.ok ? `${site.playground}#${link.value}` : undefined;
}

/**
 * The link to an example the site publishes.
 *
 * @throws {Error} When Relay can't put it in a link, which fails the build.
 */
export async function publishedLink(markdown: string): Promise<string> {
  const link = await playgroundLink(markdown);
  if (!link) throw new Error(`No link to Playground can hold this example:\n${markdown}`);
  return link;
}
