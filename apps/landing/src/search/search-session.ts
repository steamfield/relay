/** One reader's search: which question is current, what was found, and what went wrong. Knows no elements. */
import type { FoundPage } from "./found-page";
import type { DocsIndex } from "./pagefind";

export type SearchState = {
  /** `loading` waits for the index and `searching` for its answer. */
  status: "idle" | "loading" | "searching" | "found" | "failed";
  query: string;
  /** While a search runs these are still the pages of the one before, so the list doesn't blink. */
  pages: readonly FoundPage[];
};

export type SearchSession = {
  /** The dialog opened with this text in its field. Loads the index, also after it failed. */
  open: (text: string) => void;
  /** The text changed. After a failure it only counts once the reader tries again. */
  type: (text: string) => void;
  /** Starts over with the current text after a failure. */
  retry: () => void;
};

/** What the dialog says about a state. */
export function messageOf({ status, query, pages }: SearchState): string {
  switch (status) {
    case "idle":
      return "Search the docs by a word, a command or an error code.";
    case "loading":
      return "Loading the search…";
    case "searching":
      return "Searching…";
    case "failed":
      return "The search didn't load. Check your connection and try again.";
    case "found":
      if (pages.length === 0) return `No results for “${query}”`;
      return pages.length === 1 ? "Found on 1 page" : `Found on ${pages.length} pages`;
  }
}

/**
 * Starts a session. Nothing loads until it is opened.
 *
 * @param openIndex Loads the index. Called again after a failure.
 * @param show Called with each new state.
 */
export function createSearchSession(
  openIndex: () => Promise<DocsIndex>,
  show: (state: SearchState) => void,
): SearchSession {
  let state: SearchState = { status: "idle", query: "", pages: [] };
  let index: Promise<DocsIndex> | undefined;
  let isLoaded = false;
  /** Counts the questions, so an answer can tell whether it is still wanted. */
  let latest = 0;

  const change = (next: Partial<SearchState>) => {
    state = { ...state, ...next };
    show(state);
  };

  async function ask(query: string) {
    latest += 1;
    const question = latest;
    if (!query) change({ status: "idle", query, pages: [] });
    else change({ status: isLoaded ? "searching" : "loading", query });
    try {
      index ??= openIndex();
      const docs = await index;
      isLoaded = true;
      if (question !== latest || !query) return;
      change({ status: "searching" });
      const pages = await docs.find(query);
      if (question === latest && pages) change({ status: "found", pages });
    } catch (error) {
      // The newer question waits for the same index, so it says what is wrong.
      if (question !== latest) return;
      index = undefined;
      isLoaded = false;
      console.error("The docs search failed.", error);
      change({ status: "failed", pages: [] });
    }
  }

  return {
    open(text) {
      const query = text.trim();
      if (!index || query !== state.query) void ask(query);
    },
    type(text) {
      const query = text.trim();
      if (state.status === "failed") change({ query });
      else if (query !== state.query) void ask(query);
    },
    retry: () => void ask(state.query),
  };
}
