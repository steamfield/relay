/** Opens and folds the flowchart's listing. The stylesheet hides a folded listing's lines. */
import { find } from "../../dom/find";

/**
 * Shows and connects the button of the listing in `section`, and folds the listing.
 *
 * @returns Folds the listing unless its example is the one given, so out of sight it holds no room.
 * @throws {Error} When there is no listing, or it has no button.
 */
export function startFolding(section: HTMLElement): (example: string) => void {
  const listing = find(section, "[data-listing]");
  const button = find(listing, "[data-fold]");
  const setOpen = (open: boolean) => {
    listing.toggleAttribute("data-folded", !open);
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => {
    const open = listing.hasAttribute("data-folded");
    setOpen(open);
    // The lines that went were above the button, which can leave it past the top of the window.
    if (!open) button.scrollIntoView({ block: "nearest", behavior: "instant" });
  });
  listing.dataset.foldable = "";
  setOpen(false);
  return (example) => {
    if (listing.dataset.example !== example) setOpen(false);
  };
}
