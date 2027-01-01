/**
 * Lets a reader edit the source above a drawing and watch the drawing change. Until they press Edit the page
 * has only the listing, and a page without scripts has no button.
 */
import { find } from "../../dom/find";
import { drawingAfter } from "./drawing-after";

const DIDNT_LOAD = "Didn’t load, try again";

/** Loads the editor and opens it. A failure is logged, and the page stays as it was. */
async function open(listing: HTMLElement, id: string): Promise<boolean> {
  try {
    const { openEditor } = await import("./live-example");
    return await openEditor(listing, id);
  } catch (error) {
    console.error("The editor for an example in the docs didn't load.", error);
    return false;
  }
}

/** Adds an Edit button to each listing in `article` that has a drawing. */
export function offerEditing(article: HTMLElement): void {
  [...article.querySelectorAll<HTMLElement>("[data-docs-example]")].forEach((listing, index) => {
    if (!drawingAfter(listing)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "docs-edit";
    button.textContent = "Edit";
    button.addEventListener("click", async () => {
      if (button.getAttribute("aria-busy") === "true") return;
      button.setAttribute("aria-busy", "true");
      button.textContent = "Loading";
      if (await open(listing, `live-${index}`)) return;
      button.removeAttribute("aria-busy");
      button.textContent = DIDNT_LOAD;
    });
    find(listing, "[data-copy]").before(button);
  });
}
