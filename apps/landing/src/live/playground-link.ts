/** Makes the address that opens a file in Playground. The address carries the file itself. */
import { encodeLink } from "@steamfield/relay/link";
import { site } from "../site";

/**
 * Puts a file in a link to Playground on this site.
 *
 * @param markdown The whole file, with its fences.
 * @returns The full address, or `undefined` when Relay can't put the file in a link.
 */
export async function playgroundLink(markdown: string): Promise<string | undefined> {
  const link = await encodeLink(markdown);
  if (!link.ok) return undefined;
  return new URL(`#${link.value}`, new URL(site.playground, location.href)).href;
}
