/** Connects the search on every page: the header's button and the keys open the dialog, and closing it goes back. */
import { find } from "../dom/find";
import { createSearchDialog } from "./search-dialog";
import { asksForSearch, isApple, takesText } from "./shortcuts";

/** Makes the header's button work and shows it. Nothing of the search index loads until the dialog opens. */
export function startSearch(): void {
  const button = find<HTMLButtonElement>(document, "[data-search-open]");
  const dialog = find<HTMLDialogElement>(document, "[data-search]");
  const openDialog = createSearchDialog(dialog);
  const apple = isApple(navigator.platform);
  let opener: Element | null = null;

  const open = () => {
    opener = document.activeElement;
    openDialog();
  };

  button.addEventListener("click", open);
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented) return;
    if (!asksForSearch(event, { typing: takesText(event.target), apple })) return;
    // Also when the dialog is open, because the browser has uses of its own for these keys.
    event.preventDefault();
    if (!dialog.open) open();
  });
  dialog.addEventListener("close", () => {
    // With nothing focused the browser would leave the keyboard at the start of the page.
    const canGoBack = opener !== document.body && opener?.isConnected;
    const target = canGoBack && opener instanceof HTMLElement ? opener : button;
    target.focus({ preventScroll: true });
  });

  find(button, "[data-search-keys]").textContent = apple ? "⌘K" : "Ctrl K";
  button.setAttribute("aria-keyshortcuts", apple ? "Meta+K /" : "Control+K /");
  button.classList.remove("invisible");
}
