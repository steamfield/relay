/** Opens and folds the listings beside the drawings. The stylesheet hides a folded listing's lines. */
import { find } from "../../dom/find";

/** Folds the listing of every example but this one, so one out of sight holds no room for its lines. */
export type FoldOthers = (example: string) => void;

function setOpen(listing: HTMLElement, open: boolean): void {
  listing.toggleAttribute("data-open", open);
  find(listing, "[data-fold]").setAttribute("aria-expanded", String(open));
}

/**
 * Connects the button of every listing in `section`.
 * @throws {Error} When a listing has no button.
 */
export function startFolding(section: HTMLElement): FoldOthers {
  const listings = [...section.querySelectorAll<HTMLElement>("[data-listing]")];
  for (const listing of listings) {
    const button = find(listing, "[data-fold]");
    button.addEventListener("click", () => {
      const open = !listing.hasAttribute("data-open");
      setOpen(listing, open);
      // The lines that went were above the button, which can leave it past the top of the window.
      if (!open) button.scrollIntoView({ block: "nearest", behavior: "instant" });
    });
  }
  return (example) => {
    for (const listing of listings)
      if (listing.dataset.example !== example) setOpen(listing, false);
  };
}
