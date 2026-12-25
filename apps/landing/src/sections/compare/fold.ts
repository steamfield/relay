/** Opens and folds the flowchart's listing. The stylesheet hides a folded listing's lines. */
import { find } from "../../dom/find";

/**
 * Connects the button of the listing in `section`.
 *
 * @returns Folds the listing unless its example is the one given, so out of sight it holds no room.
 * @throws {Error} When there is no listing, or it has no button.
 */
export function startFolding(section: HTMLElement): (example: string) => void {
  const listing = find(section, "[data-listing]");
  const button = find(listing, "[data-fold]");
  const setOpen = (open: boolean) => {
    listing.toggleAttribute("data-open", open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => {
    const open = !listing.hasAttribute("data-open");
    setOpen(open);
    // The lines that went were above the button, which can leave it past the top of the window.
    if (!open) button.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  return (example) => {
    if (listing.dataset.example !== example) setOpen(false);
  };
}
