/** Runs the search dialog: shows what the session finds, and gives the keyboard and the pointer their part. */
import { find } from "../dom/find";
import { createOptionCursor } from "./option-cursor";
import { openDocsIndex } from "./pagefind";
import { drawResults, type ResultTemplates } from "./result-list";
import { createSearchSession, messageOf, type SearchState } from "./search-session";

/** The dialog's changing parts, from SearchDialog.astro. */
function partsOf(dialog: HTMLDialogElement) {
  const templates: ResultTemplates = {
    page: find(dialog, "[data-search-page]"),
    section: find(dialog, "[data-search-section]"),
  };
  return {
    field: find<HTMLInputElement>(dialog, "[data-search-field]"),
    list: find(dialog, "[data-search-list]"),
    message: find(dialog, "[data-search-message]"),
    home: find(dialog, "[data-search-home]"),
    retry: find(dialog, "[data-search-retry]"),
    templates,
  };
}

/**
 * Connects the dialog in SearchDialog.astro.
 *
 * @returns Opens it. The search index starts to load the first time.
 */
export function createSearchDialog(dialog: HTMLDialogElement): () => void {
  const { field, list, message, home, retry, templates } = partsOf(dialog);
  const cursor = createOptionCursor(field);
  const session = createSearchSession(openDocsIndex, show);
  let drawn: SearchState["pages"] = [];
  let isAnswered = true;
  /** Enter came before the answer, so the first result opens when it is there. */
  let followsAnswer = false;
  let startsOutside = false;

  function show(state: SearchState) {
    const text = messageOf(state);
    // Writing the same words again would make a screen reader repeat them.
    if (message.textContent !== text) message.textContent = text;
    isAnswered = state.status !== "loading" && state.status !== "searching";
    home.hidden = state.status !== "found" || state.pages.length > 0;
    retry.hidden = state.status !== "failed";
    if (state.pages !== drawn) {
      drawn = state.pages;
      list.hidden = drawn.length === 0;
      list.scrollTop = 0;
      cursor.reset(drawResults(list, drawn, templates));
    }
    if (!isAnswered || !followsAnswer) return;
    followsAnswer = false;
    cursor.follow();
  }

  field.addEventListener("input", () => {
    followsAnswer = false;
    session.type(field.value);
  });
  field.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") cursor.move(1);
    else if (event.key === "ArrowUp") cursor.move(-1);
    else if (event.key !== "Enter") return;
    // The list still has the answer to the question before.
    else if (!isAnswered) followsAnswer = true;
    else cursor.follow();
    event.preventDefault();
  });
  list.addEventListener("pointermove", ({ target }) => cursor.point(target));
  retry.addEventListener("click", () => {
    session.retry();
    field.focus();
  });
  dialog.addEventListener("close", () => {
    followsAnswer = false;
  });
  // The panel fills the dialog's box, so a press on the dialog itself is on the page behind it. Selecting the
  // field's text can end there too, so the press has to start there.
  dialog.addEventListener("pointerdown", ({ target }) => {
    startsOutside = target === dialog;
  });
  dialog.addEventListener("click", (event) => {
    const { target } = event;
    if (!(target instanceof Element)) return;
    if (target.closest("[data-search-close]") || (target === dialog && startsOutside))
      dialog.close();
    // A new tab leaves the search where it is.
    const opensHere = !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    if (opensHere && target.closest("a")) dialog.close();
  });

  return () => {
    dialog.showModal();
    field.focus();
    field.select();
    session.open(field.value);
  };
}
