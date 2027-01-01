/** Keeps the link over an example on the file the reader is editing. */
import { find } from "../dom/find";
import { site } from "../site";
import { playgroundLink } from "./playground-link";

/**
 * Keeps the link in `example` on the file as it is now. A file no link can hold, such as an empty one, gets
 * the address of Playground itself.
 *
 * @param markdown The whole file at the time of the call.
 * @returns Makes the link again. Call it after every change.
 * @throws {Error} When there is no link.
 */
export function followFile(example: HTMLElement, markdown: () => string): () => Promise<void> {
  const open = find<HTMLAnchorElement>(example, "[data-open-playground]");
  return async () => {
    const file = markdown();
    const link = await playgroundLink(file);
    // A later change makes its own link.
    if (file === markdown()) open.href = link ?? site.playground;
  };
}
