/** Keeps the link over an example on the file the reader is editing. */
import { find } from "../dom/find";
import { site } from "../site";
import { playgroundLink } from "./playground-link";

/**
 * Keeps the link in `example` on the file as it is now. A file no link can hold, such as an empty one, gets
 * the address of Playground itself. Making a link takes a moment, so a press that comes sooner waits for it.
 *
 * @param markdown The whole file at the time of the call.
 * @returns Makes the link again. Call it after every change.
 * @throws {Error} When there is no link.
 */
export function followFile(example: HTMLElement, markdown: () => string): () => Promise<void> {
  const open = find<HTMLAnchorElement>(example, "[data-open-playground]");
  let held = markdown();

  async function update() {
    const file = markdown();
    const link = await playgroundLink(file);
    // A later change makes its own link.
    if (file !== markdown()) return;
    open.href = link ?? site.playground;
    held = file;
  }

  open.addEventListener("click", async (event) => {
    if (held === markdown()) return;
    event.preventDefault();
    // Another change can come while the link is made.
    while (held !== markdown()) await update();
    window.open(open.href, "_blank", "noopener");
  });
  return update;
}
